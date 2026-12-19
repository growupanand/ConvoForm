import { checkNThrowErrorFormSubmissionLimit } from "@/actions";
import {
  assertRequestConversationToken,
  attachConversationToken,
} from "@/lib/conversationToken";
import { sendErrorMessage } from "@/lib/errorHandlers";
import { createNextjsLogger } from "@/lib/logger";
import {
  CoreService,
  type CoreServiceUIMessage,
  createErrorStreamResponse,
  createStreamResponseWithWriter,
} from "@convoform/ai";
import { auth } from "@convoform/api";
import {
  ConversationAccessError,
  createConversation,
  getTrustedConversationForRespondent,
  patchConversation,
  validatePhotoAnswer,
  validateVideoAnswer,
} from "@convoform/api/src/actions/conversation";
import { isFormOrganizationMember } from "@convoform/api/src/actions/conversation/isFormOrganizationMember";
import {
  getOneFormWithFields,
  getPublishedFormWithFields,
} from "@convoform/api/src/actions/form";
import { getClientIp } from "@convoform/api/src/lib/clientIp";
import { db, eq } from "@convoform/db";
import {
  coreConversationSchema,
  form,
  getFormLanguages,
  normalizeLanguageCode,
  respondentMetadataSchema,
  sanitizeTrackingParams,
} from "@convoform/db/src/schema";
import { enforceRateLimit } from "@convoform/rate-limiter";
import { createEdgeTracer } from "@convoform/tracing";
import { geolocation } from "@vercel/functions";
import { headers } from "next/headers";
import { type NextRequest, after, userAgent } from "next/server";
import { z } from "zod/v4";
import { getOnUpdateConversationHandler } from "./onUpdateConversation";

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
  answerText: z.string().min(1),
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

/**
 * Validate a language against the form's enabled list. Returns `null` when the
 * language is not enabled for this form.
 */
function resolveEnabledLanguage(
  rawLanguage: string | undefined,
  formData: {
    defaultLanguage?: string | null;
    enabledLanguages?: readonly string[] | null;
  },
) {
  const normalized = normalizeLanguageCode(rawLanguage);
  if (!normalized) return null;

  const languages = getFormLanguages(formData);
  return languages.includes(normalized) ? normalized : null;
}

export async function POST(request: NextRequest) {
  // Initialize tracer for this request
  const tracer = createEdgeTracer("convoform-server");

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
      const requestedForm = await db.query.form.findFirst({
        where: eq(form.id, parsedRequestBody.formId),
        columns: {
          id: true,
          organizationId: true,
        },
      });

      if (!requestedForm) {
        throw new Error("Form not found");
      }

      const session = await auth.api.getSession({
        headers: request.headers,
      });
      const userId = session?.user.id;
      const isOwnerPreviewFromMembership = await isFormOrganizationMember(
        requestedForm.organizationId,
        userId,
        { db },
      );

      // The editor preview asks for the draft; only organization members are
      // allowed to receive it. Everyone else gets the latest published version.
      const useDraftPreview =
        parsedRequestBody.previewDraft === true && isOwnerPreviewFromMembership;

      const formWithFormFields = useDraftPreview
        ? await getOneFormWithFields(parsedRequestBody.formId, { db })
        : await getPublishedFormWithFields(parsedRequestBody.formId, { db });

      if (!formWithFormFields) {
        throw new Error("Form not found");
      }

      // The form's declared names are authoritative. Undeclared URL params are
      // dropped even if the browser sent them.
      const trackingParams = sanitizeTrackingParams(
        formWithFormFields.hiddenFields,
        parsedRequestBody.trackingParams,
      );

      // Parse metadata using the schema
      const metaData = await respondentMetadataSchema.parseAsync({
        userAgent: userAgentInformation,
        geoDetails: geoInformation,
        // Owner preview is derived only from org membership. Never trust a
        // browser-sent flag.
        isOwnerPreview: isOwnerPreviewFromMembership,
        language:
          resolveEnabledLanguage(
            parsedRequestBody.language,
            formWithFormFields,
          ) ??
          formWithFormFields.defaultLanguage ??
          "en",
        ...(Object.keys(trackingParams).length > 0 ? { trackingParams } : {}),
      });

      // Owner previews do not count as responses, so an organization at its
      // limit can still test its forms from the editor.
      if (!isOwnerPreviewFromMembership) {
        await checkNThrowErrorFormSubmissionLimit(formWithFormFields);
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

      let onUpdateConversation:
        | ReturnType<typeof getOnUpdateConversationHandler>
        | undefined;

      const response =
        await createStreamResponseWithWriter<CoreServiceUIMessage>(
          async (writer) => {
            onUpdateConversation = getOnUpdateConversationHandler(writer, {
              db,
              tracer,
            });

            const coreService = new CoreService({
              conversation: newConversation,
              onUpdateConversation,
              tracer,
              validateVideoAnswer: (input) =>
                validateVideoAnswer(input, { db }),
              validatePhotoAnswer: (input) =>
                validatePhotoAnswer(input, { db }),
            });

            const initialConversationStream = await coreService.initialize();
            writer.merge(initialConversationStream);
          },
          async () => {
            await onUpdateConversation?.flush();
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

    const session = await auth.api.getSession({ headers: request.headers });
    const userId = session?.user.id;
    const { conversation: trustedConversation, currentFieldId } =
      await getTrustedConversationForRespondent(
        {
          conversationId,
          formId: parsedRequestBody.formId,
          currentFieldId: parsedRequestBody.coreConversation.currentFieldId,
        },
        userId,
        { db },
      );

    const logger = createNextjsLogger().withContext({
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
                deferCompletionSideEffects: (task) => {
                  resolveCompletionSideEffects(task);
                },
              },
            },
          },
        );

        coreService = new CoreService({
          conversation: trustedConversation,
          onUpdateConversation,
          tracer,
          validateVideoAnswer: (input) => validateVideoAnswer(input, { db }),
          validatePhotoAnswer: (input) => validatePhotoAnswer(input, { db }),
          // The end screen renders from the final conversation snapshot.
          includeEndMessageInStream: false,
        });
        logger.info("Server: CoreService initialized");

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
      },
      async () => {
        try {
          await onUpdateConversation?.flush();
          finalSaveSucceeded = true;
        } finally {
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
    });

    return response;
  } catch (error) {
    console.log("\n\n ------> error in conversation route", error);

    // Flush traces even on error
    after(async () => {
      await tracer.flush();
    });

    if (error instanceof ConversationAccessError) {
      return sendErrorMessage(error.message, error.statusCode);
    }

    return createErrorStreamResponse(error as Error);
  }
}
