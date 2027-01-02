import {
  assertRequestConversationToken,
  attachConversationToken,
} from "@/lib/conversationToken";
import { sendErrorMessage } from "@/lib/errorHandlers";
import {
  CoreService,
  type CoreServiceUIMessage,
  createErrorStreamResponse,
  createStreamResponseWithWriter,
} from "@convoform/ai";
import { isUserEmployee } from "@convoform/analytics";
import { auth } from "@convoform/api";
import {
  ConversationAccessError,
  assertCanStartConversation,
  createConversation,
  getTrustedConversationForRespondent,
  patchConversation,
  validatePhotoAnswer,
  validateVideoAnswer,
} from "@convoform/api/src/actions/conversation";
import { isFormOrganizationMember } from "@convoform/api/src/actions/conversation/isFormOrganizationMember";
import {
  type ConversationFailureStage,
  type RespondentEventTracker,
  createRespondentEventTracker,
} from "@convoform/api/src/actions/conversation/respondentEvents";
import {
  MAX_ANSWER_LENGTH,
  assertRespondentTurnAllowed,
  enforceConversationStartLimit,
} from "@convoform/api/src/actions/conversation/respondentTurnLimits";
import {
  getOneFormWithFields,
  getPublishedFormWithFields,
} from "@convoform/api/src/actions/form";
import {
  createOrganizationAiSession,
  findFormWithOrganizationAi,
  isOrgUsingByok,
} from "@convoform/api/src/lib/aiCredentials/organizationAi";
import { getClientIp } from "@convoform/api/src/lib/clientIp";
import {
  describeErrorForLog,
  getPublicErrorMessage,
} from "@convoform/api/src/lib/publicError";
import { db, eq } from "@convoform/db";
import { coreConversationSchema, form } from "@convoform/db/src/schema";
import { createLogger } from "@convoform/logger";
import { enforceRateLimit } from "@convoform/rate-limiter";
import { createEdgeTracer } from "@convoform/tracing";
import { geolocation } from "@vercel/functions";
import { headers } from "next/headers";
import { type NextRequest, after, userAgent } from "next/server";
import { z } from "zod/v4";
import { getOnUpdateConversationHandler } from "./onUpdateConversation";
import {
  resolveEnabledLanguage,
  resolveNewConversation,
} from "./resolveNewConversation";

export const runtime = "nodejs";
export const maxDuration = 60;

const trackingParamsRequestSchema = z
  .record(z.string().min(1).max(100), z.string().max(2000))
  .refine(
    (params) => Object.keys(params).length <= 100,
    "Too many tracking parameters",
  )
  .optional();

const newConversationRequestSchema = z.object({
  type: z.literal("new"),
  formId: z.string().min(1),
  coreConversation: z.null(),
  /**
   * URL parameters captured by the form viewer. Only the names declared on the
   * form are kept; the server never trusts this object as-is.
   */
  trackingParams: trackingParamsRequestSchema,
  /**
   * Set by the editor preview only. The server verifies organization
   * membership before switching to the draft read.
   */
  previewDraft: z.boolean().optional(),
  /** Respondent language chosen on the welcome screen. */
  language: z.string().min(1).max(10).optional(),
});

const existingConversationRequestSchema = z.object({
  type: z.literal("existing"),
  formId: z.string().min(1),
  answerText: z.string().min(1).max(MAX_ANSWER_LENGTH),
  /** Sent when the language changed while an answer request was preparing. */
  language: z.string().min(1).max(10).optional(),
  coreConversation: z
    .object({
      id: z.string().min(1),
      currentFieldId: z.string().min(1).nullable().optional(),
    })
    .passthrough(),
});

const switchLanguageRequestSchema = z.object({
  type: z.literal("switchLanguage"),
  formId: z.string().min(1),
  language: z.string().min(1).max(10),
  coreConversation: z
    .object({
      id: z.string().min(1),
      currentFieldId: z.string().min(1).nullable().optional(),
    })
    .passthrough(),
});

const requestSchema = z.discriminatedUnion("type", [
  newConversationRequestSchema,
  existingConversationRequestSchema,
  switchLanguageRequestSchema,
]);

export async function POST(request: NextRequest) {
  // Initialize tracer for this request
  const tracer = createEdgeTracer("convoform-server");

  // Known once the form or the conversation is verified. Errors thrown before
  // that cannot be attributed to a form and are not tracked.
  let eventTracker: RespondentEventTracker | undefined;
  let failureStage: ConversationFailureStage = "start";

  // Note: We'll set the trace ID from conversationId below, after we have it

  try {
    const requestBody = await request.json();
    const parsedRequestBody = await requestSchema.parseAsync(requestBody);

    if (parsedRequestBody.type === "new") {
      // For new conversations, we need to create the conversation FIRST
      // so we can use its ID as the trace ID before starting any spans

      // Extract user-agent and geo information from request headers
      const userAgentInformation = userAgent({ headers: await headers() });
      const geoInformation = geolocation({ headers: await headers() });

      // Resolve the organization from the form row before choosing the read.
      // Its own AI keys are read in the same query.
      const requestedForm = await findFormWithOrganizationAi((aiRelations) =>
        db.query.form.findFirst({
          where: eq(form.id, parsedRequestBody.formId),
          columns: {
            id: true,
            organizationId: true,
          },
          with: aiRelations,
        }),
      );

      if (!requestedForm) {
        throw new Error("Form not found");
      }
      const byok = createOrganizationAiSession(requestedForm.organizationAi, {
        db,
      });

      const session = await auth.api.getSession({
        headers: request.headers,
      });
      const userId = session?.user.id;

      const { formWithFormFields, metaData, isOwnerPreview } =
        await resolveNewConversation(
          {
            formId: parsedRequestBody.formId,
            organizationId: requestedForm.form.organizationId,
            previewDraft: parsedRequestBody.previewDraft,
            trackingParams: parsedRequestBody.trackingParams,
            language: parsedRequestBody.language,
            userId,
            isUserEmployee: isUserEmployee(session?.user.email ?? ""),
            userAgent: userAgentInformation,
            geoDetails: geoInformation,
          },
          { db },
          {
            isFormOrganizationMember,
            getOneFormWithFields,
            getPublishedFormWithFields,
          },
        );

      eventTracker = createRespondentEventTracker({
        id: null,
        formId: formWithFormFields.id,
        formVersionId: formWithFormFields.formVersionId,
        organizationId: formWithFormFields.organizationId,
        metaData,
      });

      // Owner previews do not count as responses, so an organization at its
      // limit can still test its forms from the editor.
      if (!isOwnerPreview) {
        await enforceConversationStartLimit({
          visitor: getClientIp({ headers: request.headers }),
          formId: formWithFormFields.id,
          usesSharedAi: !isOrgUsingByok(byok),
        });
        await assertCanStartConversation(
          { form: formWithFormFields, byok },
          { db },
        );
      }

      // Create new conversation with metadata (before tracing)
      const fieldsWithEmptyData = formWithFormFields.formFields.map(
        (field) => ({
          id: field.id,
          fieldName: field.fieldName,
          fieldDescription: field.fieldDescription,
          fieldValue: null,
          fieldConfiguration: field.fieldConfiguration,
        }),
      );

      const conversationData = await createConversation(
        {
          formId: formWithFormFields.id,
          formVersionId: formWithFormFields.formVersionId,
          name: "New Conversation",
          organizationId: formWithFormFields.organizationId,
          transcript: [],
          formFieldResponses: fieldsWithEmptyData,
          formOverview: formWithFormFields.overview,
          metaData,
        },
        { db },
      );

      // NOW set the trace ID to conversationId - all subsequent spans will use this
      tracer.setTraceId(conversationData.id);

      // Create CoreConversation with form data
      const newConversation = coreConversationSchema.parse({
        ...conversationData,
        form: formWithFormFields,
      });

      const conversationTracker = createRespondentEventTracker(newConversation);
      eventTracker = conversationTracker;
      const finishTracking = keepAliveForEvents(conversationTracker);

      let onUpdateConversation:
        | ReturnType<typeof getOnUpdateConversationHandler>
        | undefined;

      const response =
        await createStreamResponseWithWriter<CoreServiceUIMessage>(
          async (writer) => {
            onUpdateConversation = getOnUpdateConversationHandler(
              writer,
              {
                db,
                tracer,
              },
              { saveOptions: { patchOptions: { byok } } },
            );

            const coreService = new CoreService({
              trackEvent: conversationTracker.track,
              conversation: newConversation,
              onUpdateConversation,
              tracer,
              byok,
              validateVideoAnswer: (input) =>
                validateVideoAnswer(input, { db }),
              validatePhotoAnswer: (input) =>
                validatePhotoAnswer(input, { db }),
            });

            try {
              const initialConversationStream = await coreService.initialize();
              writer.merge(initialConversationStream);
            } catch (error) {
              conversationTracker.trackFailure("start", error);
              throw error;
            }
          },
          async () => {
            try {
              await onUpdateConversation?.flush();
            } catch (error) {
              conversationTracker.trackFailure("save", error);
              throw error;
            } finally {
              finishTracking();
            }
          },
        );

      return await attachConversationToken(response, {
        conversationId: conversationData.id,
        formId: conversationData.formId,
        organizationId: conversationData.organizationId,
      });
    }

    // Existing conversation processing
    const conversationId = parsedRequestBody.coreConversation.id;
    await assertRequestConversationToken(request, conversationId);
    await enforceRateLimit.CONVERSATION_ANSWER(conversationId);
    await enforceRateLimit.CONVERSATION_ANSWER_PER_IP(
      getClientIp({ headers: request.headers }),
    );

    failureStage =
      parsedRequestBody.type === "switchLanguage"
        ? "switch_language"
        : "answer";
    eventTracker = createRespondentEventTracker({
      id: conversationId,
      formId: parsedRequestBody.formId,
    });

    const {
      conversation: trustedConversation,
      currentFieldId,
      organizationAi,
    } = await getTrustedConversationForRespondent(
      {
        conversationId,
        formId: parsedRequestBody.formId,
        currentFieldId: parsedRequestBody.coreConversation.currentFieldId,
      },
      { db },
    );
    assertRespondentTurnAllowed({
      conversation: trustedConversation,
      currentFieldId,
      answerText:
        parsedRequestBody.type === "existing"
          ? parsedRequestBody.answerText
          : "",
    });
    const byok = createOrganizationAiSession(organizationAi, { db });

    const conversationTracker =
      createRespondentEventTracker(trustedConversation);
    eventTracker = conversationTracker;

    const logger = createLogger().withContext({
      conversationId,
    });

    logger.info("Server: Request started");

    const isSwitchLanguage = parsedRequestBody.type === "switchLanguage";
    let switchedLanguage: ReturnType<typeof resolveEnabledLanguage> = null;

    if (parsedRequestBody.type === "switchLanguage") {
      switchedLanguage = resolveEnabledLanguage(
        parsedRequestBody.language,
        trustedConversation.form,
      );

      if (!switchedLanguage) {
        throw new ConversationAccessError(
          "This language is not available for this form",
          400,
        );
      }

      // Toggling language must not be a free way to burn model quota.
      await enforceRateLimit.AI_PUBLIC_SESSION(
        getClientIp({ headers: request.headers }),
      );
    } else if (parsedRequestBody.language) {
      const answerLanguage = resolveEnabledLanguage(
        parsedRequestBody.language,
        trustedConversation.form,
      );

      if (!answerLanguage) {
        throw new ConversationAccessError(
          "This language is not available for this form",
          400,
        );
      }

      // A switch whose re-ask has not run yet: remember the language before
      // the next question is generated. No re-ask happens on this path.
      trustedConversation.metaData = {
        ...trustedConversation.metaData,
        language: answerLanguage,
      };
    }

    // Set trace ID to conversationId so all spans for this conversation share one trace
    tracer.setTraceId(conversationId);

    let onUpdateConversation:
      | ReturnType<typeof getOnUpdateConversationHandler>
      | undefined;
    let coreService: CoreService | undefined;
    const finishTracking = keepAliveForEvents(conversationTracker);
    let finalSaveSucceeded = false;

    // Completion side effects (labels, insights, email, webhooks) are slow.
    // The stream flush hands them back here so they can run after the response,
    // once the conversation row itself has been saved.
    let resolveCompletionSideEffects = (_task?: () => Promise<void>): void => {
      // Replaced by the Promise executor below.
    };
    const completionSideEffectsReady = new Promise<
      (() => Promise<void>) | undefined
    >((resolve) => {
      resolveCompletionSideEffects = resolve;
    });

    const response = await createStreamResponseWithWriter<CoreServiceUIMessage>(
      async (writer) => {
        onUpdateConversation = getOnUpdateConversationHandler(
          writer,
          {
            db,
            tracer,
          },
          {
            saveOptions: {
              patchOptions: {
                byok,
                deferCompletionSideEffects: (task) => {
                  resolveCompletionSideEffects(task);
                },
              },
            },
          },
        );

        coreService = new CoreService({
          trackEvent: conversationTracker.track,
          conversation: trustedConversation,
          onUpdateConversation,
          tracer,
          byok,
          validateVideoAnswer: (input) => validateVideoAnswer(input, { db }),
          validatePhotoAnswer: (input) => validatePhotoAnswer(input, { db }),
          // The end screen renders from the final conversation snapshot.
          includeEndMessageInStream: false,
        });
        logger.info("Server: CoreService initialized");

        try {
          const conversationStream =
            isSwitchLanguage && switchedLanguage
              ? await coreService.switchLanguage(switchedLanguage)
              : await coreService.process(
                  parsedRequestBody.type === "existing"
                    ? parsedRequestBody.answerText
                    : "",
                  currentFieldId,
                );
          writer.merge(conversationStream);
        } catch (error) {
          conversationTracker.trackFailure(failureStage, error);
          throw error;
        }
      },
      async () => {
        try {
          await onUpdateConversation?.flush();
          finalSaveSucceeded = true;
        } catch (error) {
          conversationTracker.trackFailure("save", error);
          throw error;
        } finally {
          finishTracking();
          // If the save did not defer any work, release the after() task.
          resolveCompletionSideEffects();
        }
      },
    );

    after(async () => {
      // The stream flush runs before this resolves. If it never runs (stream
      // error), fall through after a short grace period.
      const sideEffectsTask = await new Promise<
        (() => Promise<void>) | undefined
      >((resolve) => {
        const timeout = setTimeout(() => resolve(undefined), 15_000);
        void completionSideEffectsReady.then((task) => {
          clearTimeout(timeout);
          resolve(task);
        });
      });

      const nameTask =
        finalSaveSucceeded && coreService?.isConversationComplete() === true
          ? coreService.generateAndUpdateConversationName(async (name) => {
              await patchConversation({ id: conversationId, name }, { db });
            })
          : Promise.resolve();

      await Promise.allSettled([sideEffectsTask?.(), nameTask]);
      await conversationTracker.settle();
    });

    return response;
  } catch (error) {
    console.error("Error in conversation route:", describeErrorForLog(error));

    // Flush traces even on error
    after(async () => {
      await tracer.flush();
    });

    // Access errors (finished or unknown conversation) are not form failures.
    if (eventTracker && !(error instanceof ConversationAccessError)) {
      const failedRequestTracker = eventTracker;
      failedRequestTracker.trackFailure(failureStage, error);
      after(() => failedRequestTracker.settle());
    }

    if (error instanceof ConversationAccessError) {
      return sendErrorMessage(error.message, error.statusCode);
    }

    return createErrorStreamResponse(getPublicErrorMessage(error));
  }
}

/** Slightly above the 30s limit of a streamed AI question. */
const STREAM_END_TIMEOUT_MS = 35_000;

/**
 * Keeps the function alive until the stream has ended and its events are sent.
 * If the browser closes, the stream never reports its end, but the AI call
 * still runs: the timeout leaves enough time for its failure to be recorded.
 */
function keepAliveForEvents(tracker: RespondentEventTracker): () => void {
  let finish = (): void => {
    // Replaced by the Promise executor below.
  };
  const streamEnded = new Promise<void>((resolve) => {
    finish = resolve;
  });

  after(async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      streamEnded,
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, STREAM_END_TIMEOUT_MS);
      }),
    ]);
    clearTimeout(timer);
    await tracker.settle();
  });

  return finish;
}
