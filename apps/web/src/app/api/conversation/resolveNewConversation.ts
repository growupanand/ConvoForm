import type { PublishedFormWithFields } from "@convoform/api/src/actions/form";
import type { ActionContext } from "@convoform/api/src/types/actionContextType";
import {
  type RespondentMetadata,
  getFormLanguages,
  normalizeLanguageCode,
  respondentMetadataSchema,
  sanitizeTrackingParams,
} from "@convoform/db/src/schema";

/**
 * Validate a language against the form's enabled list. Returns `null` when the
 * language is not enabled for this form.
 */
export function resolveEnabledLanguage(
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

export type NewConversationResolutionDeps = {
  isFormOrganizationMember: (
    organizationId: string,
    userId: string | null | undefined,
    ctx: Pick<ActionContext, "db">,
  ) => Promise<boolean>;
  getOneFormWithFields: (
    formId: string,
    ctx: ActionContext,
  ) => Promise<PublishedFormWithFields | undefined>;
  getPublishedFormWithFields: (
    formId: string,
    ctx: ActionContext,
  ) => Promise<PublishedFormWithFields | undefined>;
};

export type ResolveNewConversationInput = {
  formId: string;
  organizationId: string;
  previewDraft?: boolean;
  trackingParams?: Record<string, string>;
  language?: string;
  userId?: string | null;
  /** Marks test responses from ConvoForm employees for analytics. */
  isUserEmployee?: boolean;
  userAgent?: RespondentMetadata["userAgent"];
  geoDetails?: RespondentMetadata["geoDetails"];
};

/**
 * Resolve the form version and metadata for a new `/api/conversation` request.
 *
 * Only an explicit draft preview from an organization member is an owner
 * preview. Public `/view/[formId]` submissions stay real responses even when
 * the respondent is signed in as an organization member.
 */
export async function resolveNewConversation(
  input: ResolveNewConversationInput,
  ctx: ActionContext,
  deps: NewConversationResolutionDeps,
): Promise<{
  formWithFormFields: PublishedFormWithFields;
  metaData: RespondentMetadata;
  isOwnerPreview: boolean;
}> {
  const isOrganizationMember = await deps.isFormOrganizationMember(
    input.organizationId,
    input.userId,
    ctx,
  );

  // Only an explicit draft preview from an organization member is an owner
  // preview. Everyone else gets the latest published version.
  const isOwnerPreview = input.previewDraft === true && isOrganizationMember;

  const formWithFormFields = isOwnerPreview
    ? await deps.getOneFormWithFields(input.formId, ctx)
    : await deps.getPublishedFormWithFields(input.formId, ctx);

  if (!formWithFormFields) {
    throw new Error("Form not found");
  }

  // The form's declared names are authoritative. Undeclared URL params are
  // dropped even if the browser sent them.
  const trackingParams = sanitizeTrackingParams(
    formWithFormFields.hiddenFields,
    input.trackingParams,
  );

  const metaData = await respondentMetadataSchema.parseAsync({
    userAgent: input.userAgent,
    geoDetails: input.geoDetails,
    // Only explicit draft previews are marked as owner previews. Never
    // trust a browser-sent flag for public submissions.
    isOwnerPreview,
    ...(input.isUserEmployee ? { isUserEmployee: true } : {}),
    language:
      resolveEnabledLanguage(input.language, formWithFormFields) ??
      formWithFormFields.defaultLanguage ??
      "en",
    ...(Object.keys(trackingParams).length > 0 ? { trackingParams } : {}),
  });

  return { formWithFormFields, metaData, isOwnerPreview };
}
