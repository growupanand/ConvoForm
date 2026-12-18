import type { Form, FormField } from "@convoform/db/src/schema";
import { getOrderedMockFields } from "./mockConvoFormSteps";

export type FormDraftFieldsPatch = Partial<
  Pick<
    Form,
    | "welcomeScreenTitle"
    | "welcomeScreenMessage"
    | "welcomeScreenCTALabel"
    | "customEndScreenMessage"
    | "showCustomEndScreenMessage"
    | "endScreenCTAUrl"
    | "endScreenCTALabel"
    | "overview"
    | "tone"
  >
>;

export type FormFieldDraftPatch = Partial<
  Pick<FormField, "fieldName" | "fieldDescription" | "fieldConfiguration">
>;

export type ViewerForm = Form & {
  formFields?: FormField[];
};

/** Unsaved editor state sent with stateless preview requests. */
export type DesignPreviewDraft = {
  formDraft: FormDraftFieldsPatch;
  fieldDrafts: Record<string, FormFieldDraftPatch>;
  fieldDescriptionDrafts: Record<string, string>;
  fieldOrderDraft: string[] | null;
};

export type BuildEffectiveDesignFormInput = {
  form: ViewerForm;
  formDraft: FormDraftFieldsPatch;
  fieldDrafts: Record<string, FormFieldDraftPatch>;
  fieldDescriptionDrafts: Record<string, string>;
  fieldOrderDraft: string[] | null;
};

export function mergeFieldDraft(
  fieldDescription: string | undefined,
  sheetDraft: FormFieldDraftPatch | undefined,
): FormFieldDraftPatch | undefined {
  if (fieldDescription === undefined && !sheetDraft) {
    return undefined;
  }

  return {
    ...(fieldDescription !== undefined ? { fieldDescription } : undefined),
    ...sheetDraft,
  };
}

/**
 * Overlay the editor's in-memory drafts onto the saved form so the design
 * preview and field picker both read the same effective draft.
 */
export function buildEffectiveDesignForm({
  form,
  formDraft,
  fieldDrafts,
  fieldDescriptionDrafts,
  fieldOrderDraft,
}: BuildEffectiveDesignFormInput): ViewerForm {
  const mergedFields = (form.formFields ?? []).map((field) => {
    const draft = mergeFieldDraft(
      fieldDescriptionDrafts[field.id],
      fieldDrafts[field.id],
    );
    return draft ? ({ ...field, ...draft } as FormField) : field;
  });

  const orderedFields = getOrderedMockFields({
    formFields: mergedFields,
    formFieldsOrders: fieldOrderDraft ?? form.formFieldsOrders,
  });

  return {
    ...form,
    ...formDraft,
    formFields: orderedFields,
    formFieldsOrders: orderedFields.map((field) => field.id),
  };
}
