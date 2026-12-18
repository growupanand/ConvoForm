import {
  type CoreConversation,
  type Form,
  type FormField,
  type FormFieldResponses,
  type LanguageCode,
  type RespondentMetadata,
  type Transcript,
  fieldConfigurationSchema,
  formToneSchema,
  getFormLanguages,
  normalizeLanguageCode,
  selectFormSchema,
  transcriptSchema,
} from "@convoform/db/src/schema";
import { z } from "zod/v4";
import {
  type FormDraftFieldsPatch,
  type FormFieldDraftPatch,
  type ViewerForm,
  buildEffectiveDesignForm,
} from "../components/formViewer/designDraftOverlay";

export const PREVIEW_MAX_REQUEST_BYTES = 256 * 1024;
export const PREVIEW_MAX_TRANSCRIPT_MESSAGES = 100;
export const PREVIEW_MAX_TRANSCRIPT_MESSAGE_LENGTH = 20_000;
export const PREVIEW_MAX_ANSWER_LENGTH = 20_000;
export const PREVIEW_MAX_FIELD_VALUE_LENGTH = 20_000;

export class PreviewConversationError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "PreviewConversationError";
    this.statusCode = statusCode;
  }
}

// ---------------------------------------------------------------------------
// Draft overlay schema
// ---------------------------------------------------------------------------

const formDraftSchema = z
  .object({
    welcomeScreenTitle: z.string().max(300).optional(),
    welcomeScreenMessage: z.string().max(2000).optional(),
    welcomeScreenCTALabel: z.string().max(100).optional(),
    customEndScreenMessage: z.string().max(2000).nullable().optional(),
    showCustomEndScreenMessage: z.boolean().optional(),
    endScreenCTAUrl: z.string().max(2000).nullable().optional(),
    endScreenCTALabel: z.string().max(100).nullable().optional(),
    overview: z.string().max(5000).optional(),
    tone: formToneSchema.optional(),
  })
  .strict();

const fieldDraftSchema = z
  .object({
    fieldName: z.string().max(500).optional(),
    fieldDescription: z.string().max(2000).optional(),
    fieldConfiguration: fieldConfigurationSchema.optional(),
  })
  .strict();

const maxRecordEntries = (max: number) => (value: Record<string, unknown>) =>
  Object.keys(value).length <= max;

export const previewDraftSchema = z
  .object({
    formDraft: formDraftSchema.default({}),
    fieldDrafts: z
      .record(z.string().min(1).max(100), fieldDraftSchema)
      .refine(maxRecordEntries(500), "Too many field drafts")
      .default({}),
    fieldDescriptionDrafts: z
      .record(z.string().min(1).max(100), z.string().max(2000))
      .refine(maxRecordEntries(500), "Too many field description drafts")
      .default({}),
    fieldOrderDraft: z
      .array(z.string().min(1).max(100))
      .max(500)
      .nullable()
      .default(null),
  })
  .strict();

export type PreviewDraft = z.infer<typeof previewDraftSchema>;

const emptyDraft: PreviewDraft = {
  formDraft: {},
  fieldDrafts: {},
  fieldDescriptionDrafts: {},
  fieldOrderDraft: null,
};

// ---------------------------------------------------------------------------
// Runtime state + request schemas
// ---------------------------------------------------------------------------

const previewTranscriptMessageSchema = transcriptSchema.extend({
  content: z.string().max(PREVIEW_MAX_TRANSCRIPT_MESSAGE_LENGTH),
  fieldName: z.string().max(500).optional(),
  language: z.string().max(10).optional(),
});

export const previewConversationStateSchema = z
  .object({
    /** Optional anti-cross-form guard for clients holding a snapshot. */
    formId: z.string().min(1).max(100).optional(),
    transcript: z
      .array(previewTranscriptMessageSchema)
      .max(PREVIEW_MAX_TRANSCRIPT_MESSAGES),
    fieldValue: z.record(
      z.string().min(1).max(100),
      z.string().min(1).max(PREVIEW_MAX_FIELD_VALUE_LENGTH).nullable(),
    ),
    currentFieldId: z.string().min(1).max(100).nullable(),
    finishedAt: z.union([z.null(), z.coerce.date()]).optional(),
    metaData: z
      .object({ language: z.string().min(1).max(20).optional() })
      .strict()
      .optional(),
  })
  .strict();

export type PreviewConversationState = z.infer<
  typeof previewConversationStateSchema
>;

const formIdSchema = z.string().min(1).max(100);
const languageInputSchema = z.string().min(1).max(20);

const questionRequestSchema = z
  .object({
    type: z.literal("question"),
    formId: formIdSchema,
    fieldId: z.string().min(1).max(100),
    language: languageInputSchema.optional(),
    draft: previewDraftSchema.optional(),
  })
  .strict();

const newRequestSchema = z
  .object({
    type: z.literal("new"),
    formId: formIdSchema,
    language: languageInputSchema.optional(),
    draft: previewDraftSchema.optional(),
  })
  .strict();

const existingRequestSchema = z
  .object({
    type: z.literal("existing"),
    formId: formIdSchema,
    answerText: z.string().min(1).max(PREVIEW_MAX_ANSWER_LENGTH),
    language: languageInputSchema.optional(),
    draft: previewDraftSchema.optional(),
    state: previewConversationStateSchema,
  })
  .strict();

const switchLanguageRequestSchema = z
  .object({
    type: z.literal("switchLanguage"),
    formId: formIdSchema,
    language: languageInputSchema,
    draft: previewDraftSchema.optional(),
    state: previewConversationStateSchema,
  })
  .strict();

export const previewRequestSchema = z.discriminatedUnion("type", [
  questionRequestSchema,
  newRequestSchema,
  existingRequestSchema,
  switchLanguageRequestSchema,
]);

export type PreviewRequest = z.infer<typeof previewRequestSchema>;
export type PreviewQuestionRequest = z.infer<typeof questionRequestSchema>;

export const previewFormIdSchema = z.object({
  formId: formIdSchema,
});

// ---------------------------------------------------------------------------
// Form + draft helpers
// ---------------------------------------------------------------------------

export type PreviewFormWithFields = Form & {
  formFields: FormField[];
  formFieldsOrders: string[];
  formVersionId?: string | null;
};

function getOrderedFields(form: {
  formFields: readonly FormField[];
  formFieldsOrders?: readonly string[];
}) {
  const fieldsById = new Map(form.formFields.map((field) => [field.id, field]));
  const orderedFields: FormField[] = [];
  const seenIds = new Set<string>();

  for (const fieldId of form.formFieldsOrders ?? []) {
    const field = fieldsById.get(fieldId);
    if (field && !seenIds.has(fieldId)) {
      orderedFields.push(field);
      seenIds.add(fieldId);
    }
  }

  for (const field of form.formFields) {
    if (!seenIds.has(field.id)) {
      orderedFields.push(field);
      seenIds.add(field.id);
    }
  }

  return orderedFields;
}

/**
 * Apply the editor's unsaved draft overlay to the saved draft form.
 * Unknown field ids are rejected instead of silently ignored so tampered
 * requests cannot reference fields outside the form.
 */
export function applyPreviewDraftToForm(
  form: PreviewFormWithFields,
  draft?: PreviewDraft,
): PreviewFormWithFields {
  const normalizedDraft = draft ?? emptyDraft;
  const fieldIds = new Set(form.formFields.map((field) => field.id));

  const assertKnownFieldId = (fieldId: string) => {
    if (!fieldIds.has(fieldId)) {
      throw new PreviewConversationError(
        `Unknown field id in draft: ${fieldId}`,
        400,
      );
    }
  };

  for (const fieldId of Object.keys(normalizedDraft.fieldDrafts)) {
    assertKnownFieldId(fieldId);
  }
  for (const fieldId of Object.keys(normalizedDraft.fieldDescriptionDrafts)) {
    assertKnownFieldId(fieldId);
  }
  for (const fieldId of normalizedDraft.fieldOrderDraft ?? []) {
    assertKnownFieldId(fieldId);
  }

  const effectiveForm = buildEffectiveDesignForm({
    form: form as unknown as ViewerForm,
    formDraft: normalizedDraft.formDraft as FormDraftFieldsPatch,
    fieldDrafts: normalizedDraft.fieldDrafts as Record<
      string,
      FormFieldDraftPatch
    >,
    fieldDescriptionDrafts: normalizedDraft.fieldDescriptionDrafts,
    fieldOrderDraft: normalizedDraft.fieldOrderDraft,
  });

  return effectiveForm as unknown as PreviewFormWithFields;
}

/** Resolve a requested language against the form's enabled languages. */
export function resolvePreviewLanguage(
  rawLanguage: string | undefined,
  form: Pick<PreviewFormWithFields, "defaultLanguage" | "enabledLanguages">,
): LanguageCode {
  const languages = getFormLanguages(form);

  if (rawLanguage === undefined) {
    return languages[0] ?? "en";
  }

  const normalized = normalizeLanguageCode(rawLanguage);
  if (!normalized || !languages.includes(normalized)) {
    throw new PreviewConversationError(
      "This language is not available for this form",
      400,
    );
  }

  return normalized;
}

/** Validate the runtime language carried in state, if present. */
export function resolvePreviewStateLanguage(
  state: PreviewConversationState,
  form: Pick<PreviewFormWithFields, "defaultLanguage" | "enabledLanguages">,
): LanguageCode | undefined {
  const rawLanguage = state.metaData?.language;
  if (rawLanguage === undefined) {
    return undefined;
  }
  return resolvePreviewLanguage(rawLanguage, form);
}

// ---------------------------------------------------------------------------
// Stateless conversation rebuilding
// ---------------------------------------------------------------------------

export type BuildPreviewConversationInput = {
  form: PreviewFormWithFields;
  language: LanguageCode;
  state?: PreviewConversationState;
  id?: string;
  now?: Date;
};

/**
 * Rebuild the conversation engine snapshot from the server-loaded form and
 * the client's runtime-only state. Form, organization and field definitions
 * always come from the server-loaded form (with the draft overlay applied).
 */
export function buildPreviewConversation(
  input: BuildPreviewConversationInput,
): CoreConversation {
  const { form, language, state } = input;
  const orderedFields = getOrderedFields(form);
  const fieldIds = new Set(orderedFields.map((field) => field.id));

  if (state) {
    if (state.formId !== undefined && state.formId !== form.id) {
      throw new PreviewConversationError(
        "Preview state does not belong to this form",
        400,
      );
    }

    for (const fieldId of Object.keys(state.fieldValue)) {
      if (!fieldIds.has(fieldId)) {
        throw new PreviewConversationError(
          `Unknown field id in preview state: ${fieldId}`,
          400,
        );
      }
    }

    if (state.currentFieldId && !fieldIds.has(state.currentFieldId)) {
      throw new PreviewConversationError(
        `Unknown current field id in preview state: ${state.currentFieldId}`,
        400,
      );
    }
  }

  const now = input.now ?? new Date();
  const rawFinishedAt = state?.finishedAt ?? null;
  const finishedAt =
    rawFinishedAt instanceof Date
      ? rawFinishedAt
      : rawFinishedAt
        ? new Date(rawFinishedAt)
        : null;
  const transcript = (state?.transcript ?? []) as Transcript[];
  const formFieldResponses: FormFieldResponses[] = orderedFields.map(
    (field) => ({
      id: field.id,
      fieldName: field.fieldName,
      fieldDescription: field.fieldDescription,
      fieldConfiguration: field.fieldConfiguration,
      fieldValue: state?.fieldValue[field.id] ?? null,
    }),
  );

  const metaData: RespondentMetadata = {
    isOwnerPreview: true,
    language,
  };

  return {
    id: input.id ?? `preview-${crypto.randomUUID()}`,
    name: "Preview conversation",
    formId: form.id,
    formVersionId: null,
    organizationId: form.organizationId,
    formOverview: form.overview,
    isInProgress: finishedAt === null,
    finishedAt,
    createdAt: now,
    updatedAt: now,
    metaData,
    transcript,
    formFieldResponses,
    currentFieldId: state?.currentFieldId ?? null,
    channelType: null,
    channelSenderId: null,
    form: selectFormSchema.parse(form),
  };
}
