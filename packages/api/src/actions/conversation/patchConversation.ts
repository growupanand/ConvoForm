import type { ByokSession } from "@convoform/ai/src/byok/session";
import { analytics } from "@convoform/analytics";
import { eq, sql } from "@convoform/db";
import {
  type Conversation,
  type PatchConversation,
  conversation,
  form,
  user,
} from "@convoform/db/src/schema";
import { createConversationLogger } from "@convoform/logger";
import { trpcFetchClient } from "../../lib/trpc-client";
import type { ActionContext } from "../../types/actionContextType";
import { createWebhookDeliveriesForCompletedConversation } from "../webhook/createWebhookDeliveries";
import { buildConversationAnalyticsTrackPayload } from "./conversationAnalytics";
import { generateAndSaveInsights } from "./generateAndSaveInsights";
import { generateAndSaveLabels } from "./generateAndSaveLabels";
import { markDefaultModelUse } from "./markDefaultModelUse";
import { mergeConversationMetaDataForPatch } from "./mergeConversationMetaDataForPatch";

export type PatchConversationOptions = {
  /**
   * Runs as soon as the row is updated, before webhooks, insights or email.
   * Realtime broadcasts can use this so the dashboard reflects completion
   * immediately instead of waiting for slow side effects.
   */
  onConversationUpdated?: (
    conversation: Pick<Conversation, "id" | "formId">,
  ) => void | Promise<void>;
  /**
   * Defers slow completion work (labels, webhooks, spreadsheet sync, insights,
   * owner email and integrations) until after the caller has responded.
   *
   * The conversation row itself is always updated before this runs, so the
   * respondent can safely see the end screen while these follow-ups finish.
   */
  deferCompletionSideEffects?: (task: () => Promise<void>) => void;
  /**
   * The organization's own AI keys, when the request already loaded them.
   * Labels and insights then don't read them again.
   */
  byok?: ByokSession | null;
};

export async function patchConversation(
  input: PatchConversation,
  ctx: ActionContext,
  options: PatchConversationOptions = {},
) {
  const {
    id,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    isInProgress: _isInProgress,
    ...updatedData
  } = input;

  const patchResult = await ctx.db.transaction(async (tx) => {
    // Lock the conversation row to prevent race conditions
    await tx.execute(
      sql`SELECT 1 FROM ${conversation} WHERE ${conversation.id} = ${id} FOR NO KEY UPDATE`,
    );

    /*
     * We need to check if the conversation is already finished to avoid sending duplicate emails
     * This is because the client might send multiple patch requests with finishedAt
     */
    const existingConversation = await tx.query.conversation.findFirst({
      where: eq(conversation.id, id),
      columns: {
        finishedAt: true,
        metaData: true,
      },
    });

    const usedDefaultModel = options.byok?.hasUsedDefaultModel("chat") ?? false;
    const { metaData, ...restUpdatedData } = updatedData;
    const incomingMetaData =
      metaData ??
      (usedDefaultModel ? existingConversation?.metaData ?? {} : undefined);

    const patchSet = {
      ...restUpdatedData,
      updatedAt: new Date(),
      // `isInProgress` is owned by the conversation started/stopped events.
      // A stream snapshot can still carry the value from before the started
      // event, so only completion is allowed to write it here.
      ...(updatedData.finishedAt ? { isInProgress: false } : {}),
      ...(incomingMetaData !== undefined
        ? {
            metaData: mergeConversationMetaDataForPatch(
              incomingMetaData,
              existingConversation?.metaData,
              { usedDefaultModel },
            ),
          }
        : {}),
    };

    const [updatedConversation] = await tx
      .update(conversation)
      .set(patchSet)
      .where(eq(conversation.id, id))
      .returning();

    if (!updatedConversation) {
      throw new Error("Failed to update conversation");
    }

    const isNewlyCompleted =
      updatedData.finishedAt && !existingConversation?.finishedAt;

    let isOwnerPreview = false;
    let analyticsCompletePayload: ReturnType<
      typeof buildConversationAnalyticsTrackPayload
    > | null = null;

    // Only send email if the conversation was NOT finished before, and is now finished
    if (isNewlyCompleted) {
      const result = await tx
        .select({
          userEmail: user.email,
        })
        .from(form)
        .innerJoin(user, eq(form.userId, user.id))
        .where(eq(form.id, updatedConversation.formId))
        .limit(1);

      const [data] = result;

      isOwnerPreview =
        updatedConversation.metaData?.isOwnerPreview === true ||
        existingConversation?.metaData?.isOwnerPreview === true;

      analyticsCompletePayload = buildConversationAnalyticsTrackPayload({
        ...updatedConversation,
        metaData: {
          ...updatedConversation.metaData,
          isOwnerPreview,
        },
      });

      // Preview responses must not trigger the owner notification email or
      // integration sync; both run from the emailPayload branch below.
      if (data?.userEmail && !isOwnerPreview) {
        return {
          emailPayload: {
            shouldSendEmail: true as const,
            responseId: updatedConversation.id,
          },
          isNewlyCompleted,
          isOwnerPreview,
          updatedConversation,
          analyticsConversation: updatedConversation,
          analyticsCompletePayload,
        };
      }
    }
    return {
      emailPayload: null,
      isNewlyCompleted,
      isOwnerPreview,
      updatedConversation,
      analyticsConversation: existingConversation?.finishedAt
        ? null
        : updatedConversation,
      analyticsCompletePayload,
    };
  });

  const {
    emailPayload,
    isNewlyCompleted,
    updatedConversation,
    isOwnerPreview,
    analyticsConversation,
    analyticsCompletePayload,
  } = patchResult;

  // Broadcast before analytics/webhooks/insights/email so the dashboard can
  // show the new status as soon as the row is committed.
  if (updatedConversation && options.onConversationUpdated) {
    try {
      await options.onConversationUpdated(updatedConversation);
    } catch {
      // Realtime updates must never fail the conversation patch.
    }
  }

  const logger = createConversationLogger({
    conversationId: updatedConversation?.id ?? id,
    ...(updatedConversation?.formId
      ? { formId: updatedConversation.formId }
      : {}),
    ...(updatedConversation?.organizationId
      ? { organizationId: updatedConversation.organizationId }
      : {}),
  });

  const runCompletionSideEffects = async () => {
    if (analyticsCompletePayload) {
      try {
        await analytics.track("conversation:complete", {
          ...analyticsCompletePayload,
        });
      } catch {
        // Analytics must never fail the conversation patch.
      }
    }

    if (analyticsConversation) {
      try {
        await analytics.track(
          "conversation:update",
          buildConversationAnalyticsTrackPayload(analyticsConversation),
        );
      } catch {
        // Analytics must never fail the conversation patch.
      }
    }

    if (isNewlyCompleted && updatedConversation) {
      await markDefaultModelUse(updatedConversation, ctx, options.byok);

      // Labels are written before webhook fan-out so the payload includes them.
      // They have a hard per-label timeout, so this stays within the completion
      // budget even when the provider is slow.
      if (!isOwnerPreview) {
        await generateAndSaveLabels(
          {
            ...updatedConversation,
            isOwnerPreview,
          },
          ctx,
          { byok: options.byok },
        );
      }

      // Create delivery rows before the LLM insights call so a slow or failing
      // insights request can never prevent webhooks from being queued.
      if (!isOwnerPreview) {
        try {
          await createWebhookDeliveriesForCompletedConversation(
            {
              ...updatedConversation,
              isOwnerPreview,
            },
            ctx,
          );
        } catch (error) {
          const webhookError =
            error instanceof Error ? error : new Error(String(error));

          try {
            await analytics.captureException(
              webhookError,
              updatedConversation.id,
            );
          } catch {
            // Webhook failures must never block insights or the owner email.
          }
        }
      }

      // Spreadsheet sources write on newly completed, non-preview conversations
      // even when the owner has no email. The conversation is already saved, so a
      // failed append is recorded on the source and can be retried later.
      if (!isOwnerPreview) {
        try {
          // Loaded only when a conversation actually finishes. The module pulls
          // in googleapis, which must not be evaluated on every conversation
          // patch (or imported into runtimes without Node built-ins).
          const { syncConversationToSpreadsheet } = await import(
            "../spreadsheet/syncConversation"
          );
          await syncConversationToSpreadsheet(updatedConversation, ctx);
        } catch (error) {
          logger.error("spreadsheet:sync:failed", {
            conversationId: updatedConversation.id,
            formId: updatedConversation.formId,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }

      try {
        await generateAndSaveInsights(
          {
            id: updatedConversation.id,
            formId: updatedConversation.formId,
            organizationId: updatedConversation.organizationId,
            finishedAt: updatedConversation.finishedAt,
            transcript: updatedConversation.transcript,
            formFieldResponses: updatedConversation.formFieldResponses,
            metaData: updatedConversation.metaData,
          },
          ctx,
          {
            trigger: "completed",
            isPartial: false,
            completionStatus: "completed",
            byok: options.byok,
          },
        );
      } catch (error) {
        logger.error("insights:failed", {
          trigger: "completed",
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    if (emailPayload?.shouldSendEmail) {
      // Process integrations asynchronously
      (async () => {
        try {
          await trpcFetchClient.integration.sync.mutate({
            responseId: emailPayload.responseId,
          });
        } catch (error) {
          logger.error("integration:sync:failed", {
            responseId: emailPayload.responseId,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      })();

      try {
        await trpcFetchClient.email.sendFormResponse.mutate({
          responseId: emailPayload.responseId,
        });
      } catch (error) {
        const emailError =
          error instanceof Error ? error : new Error(String(error));
        logger.error("email:sendFailed", {
          responseId: emailPayload.responseId,
          error: emailError.message,
        });

        try {
          await analytics.captureException(emailError, emailPayload.responseId);
          await analytics.track("email:sendFailed", {
            distinctId: emailPayload.responseId,
            ...(updatedConversation?.organizationId
              ? {
                  groups: {
                    organization: updatedConversation.organizationId,
                  },
                }
              : {}),
            properties: {
              conversationId: emailPayload.responseId,
              formId: updatedConversation?.formId,
              organizationId: updatedConversation?.organizationId,
            },
          });
        } catch (analyticsError) {
          logger.error("email:sendFailed:analytics:failed", {
            responseId: emailPayload.responseId,
            error:
              analyticsError instanceof Error
                ? analyticsError.message
                : String(analyticsError),
          });
        }
      }
    }
  };

  const hasCompletionSideEffects = Boolean(
    (isNewlyCompleted && updatedConversation) || emailPayload?.shouldSendEmail,
  );

  if (options.deferCompletionSideEffects && hasCompletionSideEffects) {
    options.deferCompletionSideEffects(async () => {
      try {
        await runCompletionSideEffects();
      } catch (error) {
        logger.error("conversation:completion:sideEffects:failed", {
          conversationId: updatedConversation?.id ?? id,
          error: error instanceof Error ? error.message : String(error),
        });
      } finally {
        try {
          await logger.flush();
        } catch {
          // Logging must never fail the conversation patch path.
        }
      }
    });
  } else {
    await runCompletionSideEffects();
  }

  void logger.flush().catch(() => {
    // Logging must never fail the conversation patch path.
  });
}
