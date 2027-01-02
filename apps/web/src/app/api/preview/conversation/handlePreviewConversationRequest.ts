import { sendErrorMessage, sendErrorResponse } from "@/lib/errorHandlers";
import {
  PREVIEW_MAX_REQUEST_BYTES,
  PreviewConversationError,
  type PreviewFormWithFields,
  type PreviewQuestionRequest,
  applyPreviewDraftToForm,
  buildPreviewConversation,
  previewFormIdSchema,
  previewRequestSchema,
  resolvePreviewLanguage,
  resolvePreviewStateLanguage,
} from "@/lib/previewConversation";
import {
  CoreService,
  type CoreServiceUIMessage,
  createErrorStreamResponse,
  createStreamResponseWithWriter,
  extractFieldInputType,
  streamFieldQuestion,
} from "@convoform/ai";
import {
  describeErrorForLog,
  getPublicErrorMessage,
} from "@convoform/api/src/lib/publicError";
import {
  createRepeatableGroupMessages,
  createTranslator,
} from "@convoform/common";
import type {
  CoreConversation,
  FormFieldResponses,
} from "@convoform/db/src/schema";
import {
  type RepeatableGroupMessages,
  formatRepeatableGroupQuestion,
} from "@convoform/db/src/schema/formFields/repeatableGroup";
import { resolveFieldText } from "@convoform/db/src/schema/forms/translations";
import { isRateLimitError } from "@convoform/rate-limiter";
import { NextResponse } from "next/server";
import { z } from "zod/v4";

export type PreviewConversationSession = {
  user: { id: string };
} | null;

/** The organization's own AI keys, or null for the default models. */
type PreviewByok = ConstructorParameters<typeof CoreService>[0]["byok"];

export type PreviewConversationDeps = {
  getSession: (headers: Headers) => Promise<PreviewConversationSession>;
  /** Test runs spend AI usage, so they need edit access to the form. */
  canEditForms: (organizationId: string, userId: string) => Promise<boolean>;
  getForm: (
    formId: string,
  ) => Promise<{ form: PreviewFormWithFields; byok: PreviewByok } | undefined>;
  enforceRateLimit: (userId: string) => Promise<void>;
};

type CoreServiceStream = Awaited<ReturnType<CoreService["initialize"]>>;

export async function handlePreviewConversationRequest(
  request: Request,
  deps: PreviewConversationDeps,
): Promise<Response> {
  try {
    const session = await deps.getSession(request.headers);
    const userId = session?.user.id;

    if (!userId) {
      return sendErrorMessage("Unauthorized", 401);
    }

    const rawBody = await request.text();
    if (
      new TextEncoder().encode(rawBody).byteLength > PREVIEW_MAX_REQUEST_BYTES
    ) {
      return sendErrorMessage("Preview request body is too large", 400);
    }

    let body: unknown;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return sendErrorMessage("Invalid JSON body", 400);
    }

    const formIdResult = previewFormIdSchema.safeParse(body);
    if (!formIdResult.success) {
      return sendErrorMessage("Invalid preview request", 400);
    }

    const loaded = await deps.getForm(formIdResult.data.formId);
    if (!loaded) {
      return sendErrorMessage("Form not found", 404);
    }
    const { form: savedForm, byok } = loaded;

    const canEditForms = await deps.canEditForms(
      savedForm.organizationId,
      userId,
    );
    if (!canEditForms) {
      return sendErrorMessage("Forbidden", 403);
    }

    await deps.enforceRateLimit(userId);

    const parsed = await previewRequestSchema.parseAsync(body);
    const effectiveForm = applyPreviewDraftToForm(savedForm, parsed.draft);

    if (parsed.type === "question") {
      return await handleQuestionRequest(effectiveForm, parsed, byok);
    }

    if (parsed.type === "new") {
      const language = resolvePreviewLanguage(parsed.language, effectiveForm);
      const conversation = buildPreviewConversation({
        form: effectiveForm,
        language,
      });

      return await createPreviewStreamResponse(
        conversation,
        byok,
        (coreService) => coreService.initialize(),
      );
    }

    const stateLanguage = resolvePreviewStateLanguage(
      parsed.state,
      effectiveForm,
    );

    if (parsed.type === "existing") {
      const language =
        parsed.language !== undefined
          ? resolvePreviewLanguage(parsed.language, effectiveForm)
          : stateLanguage ?? resolvePreviewLanguage(undefined, effectiveForm);
      const conversation = buildPreviewConversation({
        form: effectiveForm,
        language,
        state: parsed.state,
      });

      if (!conversation.currentFieldId) {
        throw new PreviewConversationError(
          "Current field is missing from preview state",
          400,
        );
      }
      if (conversation.finishedAt) {
        throw new PreviewConversationError(
          "Preview conversation is already complete",
          400,
        );
      }

      const currentFieldId = conversation.currentFieldId;

      return await createPreviewStreamResponse(
        conversation,
        byok,
        (coreService) => coreService.process(parsed.answerText, currentFieldId),
      );
    }

    // The conversation keeps its current language in the rebuilt snapshot so
    // `CoreService.switchLanguage` can detect the change and re-ask.
    const currentLanguage =
      stateLanguage ?? resolvePreviewLanguage(undefined, effectiveForm);
    const targetLanguage = resolvePreviewLanguage(
      parsed.language,
      effectiveForm,
    );
    const conversation = buildPreviewConversation({
      form: effectiveForm,
      language: currentLanguage,
      state: parsed.state,
    });

    return await createPreviewStreamResponse(
      conversation,
      byok,
      (coreService) => coreService.switchLanguage(targetLanguage),
    );
  } catch (error) {
    if (error instanceof PreviewConversationError) {
      return sendErrorMessage(error.message, error.statusCode);
    }

    if (error instanceof z.ZodError) {
      return sendErrorResponse(error);
    }

    if (isRateLimitError(error)) {
      return sendErrorResponse(error);
    }

    console.error(
      "Error in preview conversation route:",
      describeErrorForLog(error),
    );
    return createErrorStreamResponse(getPublicErrorMessage(error));
  }
}

async function createPreviewStreamResponse(
  conversation: CoreConversation,
  byok: PreviewByok,
  run: (coreService: CoreService) => Promise<CoreServiceStream>,
): Promise<Response> {
  return await createStreamResponseWithWriter<CoreServiceUIMessage>(
    async (writer) => {
      const coreService = new CoreService({
        conversation,
        byok,
        includeEndMessageInStream: false,
        onUpdateConversation: async (updatedConversation) => {
          writer.write({
            type: "data-conversation",
            data: structuredClone(updatedConversation),
            id: updatedConversation.id,
          });
        },
        // Preview conversations have no conversation row or uploaded media.
        // The inert media step sends a placeholder answer, which is stored in
        // memory and must advance to the next question without DB validation.
        validateVideoAnswer: async () => ({ valid: true }),
        validatePhotoAnswer: async () => ({ valid: true }),
      });

      const stream = await run(coreService);
      writer.merge(stream);
    },
  );
}

async function handleQuestionRequest(
  form: PreviewFormWithFields,
  request: PreviewQuestionRequest,
  byok: PreviewByok,
): Promise<Response> {
  const field = form.formFields.find(
    (formField) => formField.id === request.fieldId,
  );

  if (!field) {
    throw new PreviewConversationError(
      `Unknown field id: ${request.fieldId}`,
      400,
    );
  }

  const language = resolvePreviewLanguage(request.language, form);
  const defaultLanguage = resolvePreviewLanguage(undefined, form);
  const translator = createTranslator(language);
  const resolvedField = resolveFieldText(form, language, field);

  if (field.fieldConfiguration.inputType === "repeatableGroup") {
    const question = formatRepeatableGroupQuestion({
      fieldName: resolvedField.fieldName,
      fieldDescription: resolvedField.fieldDescription,
      config: field.fieldConfiguration.inputConfiguration,
      messages: createRepeatableGroupMessages(
        translator,
      ) as unknown as RepeatableGroupMessages,
      displayChildLabels: resolvedField.childFields,
    });

    return NextResponse.json({ question });
  }

  const orderedFields = form.formFields;
  const formFieldResponses: FormFieldResponses[] = orderedFields.map(
    (formField) => ({
      id: formField.id,
      fieldName: formField.fieldName,
      fieldDescription: formField.fieldDescription,
      fieldConfiguration: formField.fieldConfiguration,
      fieldValue: null,
    }),
  );
  const position = orderedFields.findIndex(
    (formField) => formField.id === field.id,
  );
  const currentField: FormFieldResponses = {
    id: field.id,
    fieldName: resolvedField.fieldName,
    fieldDescription: resolvedField.fieldDescription,
    fieldConfiguration: field.fieldConfiguration,
    fieldValue: null,
  };

  let question = "";

  try {
    const streamResult = streamFieldQuestion({
      formOverview: form.overview,
      transcript: [],
      formFieldResponses,
      currentField,
      isFirstQuestion: position === 0,
      language,
      defaultLanguage,
      tone: form.tone,
      byok,
      metadata: {
        formId: form.id,
        organizationId: form.organizationId,
        fieldType: extractFieldInputType(currentField),
      },
    });

    for await (const delta of streamResult.textStream) {
      if (delta) {
        question += delta;
      }
    }
  } catch (error) {
    console.error("Preview field question failed, using fallback", error);
  }

  if (!question.trim()) {
    question = translator.t("ask.fallbackQuestion", {
      fieldName: resolvedField.fieldName,
      fieldDescription: resolvedField.fieldDescription,
    });
  }

  return NextResponse.json({ question });
}
