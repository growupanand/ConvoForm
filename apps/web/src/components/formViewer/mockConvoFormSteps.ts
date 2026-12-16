import type { FormField } from "@convoform/db/src/schema";

export type MockConvoFormStatus = "idle" | "inProgress" | "completed";

export type MockConvoFormState = {
  status: MockConvoFormStatus;
  currentFieldId: string | null;
};

export const INITIAL_MOCK_CONVO_FORM_STATE: MockConvoFormState = {
  status: "idle",
  currentFieldId: null,
};

export type OrderedMockFieldsForm = {
  formFields?: readonly FormField[];
  formFieldsOrders?: readonly string[];
};

/**
 * Return the draft fields in the order a respondent would answer them.
 *
 * `formFieldsOrders` is the source of truth, but any field missing from it is
 * appended so a partially-saved order never hides a question in preview.
 */
export function getOrderedMockFields(form: OrderedMockFieldsForm): FormField[] {
  const fields = form.formFields ?? [];
  const fieldsById = new Map(fields.map((field) => [field.id, field]));
  const orderedFields: FormField[] = [];
  const seenIds = new Set<string>();

  for (const fieldId of form.formFieldsOrders ?? []) {
    const field = fieldsById.get(fieldId);
    if (field && !seenIds.has(fieldId)) {
      orderedFields.push(field);
      seenIds.add(fieldId);
    }
  }

  for (const field of fields) {
    if (!seenIds.has(field.id)) {
      orderedFields.push(field);
      seenIds.add(field.id);
    }
  }

  return orderedFields;
}

export function initializeMockConvoForm(
  fieldIds: readonly string[],
): MockConvoFormState {
  const firstFieldId = fieldIds[0];
  if (!firstFieldId) {
    return { ...INITIAL_MOCK_CONVO_FORM_STATE };
  }

  return {
    status: "inProgress",
    currentFieldId: firstFieldId,
  };
}

export function advanceMockConvoForm(
  state: MockConvoFormState,
  fieldIds: readonly string[],
): MockConvoFormState {
  if (state.status !== "inProgress") {
    return state;
  }

  const currentIndex = state.currentFieldId
    ? fieldIds.indexOf(state.currentFieldId)
    : -1;

  if (currentIndex < 0) {
    return initializeMockConvoForm(fieldIds);
  }

  const nextFieldId = fieldIds[currentIndex + 1];
  if (!nextFieldId) {
    return {
      status: "completed",
      currentFieldId: null,
    };
  }

  return {
    status: "inProgress",
    currentFieldId: nextFieldId,
  };
}

export function selectMockConvoFormField(
  state: MockConvoFormState,
  fieldId: string,
  fieldIds: readonly string[],
): MockConvoFormState {
  if (!fieldIds.includes(fieldId)) {
    return state;
  }

  if (state.status === "inProgress" && state.currentFieldId === fieldId) {
    return state;
  }

  return {
    status: "inProgress",
    currentFieldId: fieldId,
  };
}

export function resetMockConvoForm(): MockConvoFormState {
  return { ...INITIAL_MOCK_CONVO_FORM_STATE };
}

/**
 * Keep the current step valid when the draft fields change while previewing.
 * Editing a field keeps the same step; deleting the active field falls back to
 * the first remaining field.
 */
export function reconcileMockConvoForm(
  state: MockConvoFormState,
  fieldIds: readonly string[],
): MockConvoFormState {
  if (state.status !== "inProgress") {
    return state;
  }

  if (state.currentFieldId && fieldIds.includes(state.currentFieldId)) {
    return state;
  }

  const firstFieldId = fieldIds[0];
  if (!firstFieldId) {
    return resetMockConvoForm();
  }

  return {
    status: "inProgress",
    currentFieldId: firstFieldId,
  };
}

export function getMockConvoFormProgress(
  state: MockConvoFormState,
  fieldIds: readonly string[],
): number {
  if (state.status === "completed") {
    return 1;
  }

  if (state.status !== "inProgress" || fieldIds.length === 0) {
    return 0;
  }

  const currentIndex = state.currentFieldId
    ? fieldIds.indexOf(state.currentFieldId)
    : -1;

  if (currentIndex < 0) {
    return 0;
  }

  return currentIndex / fieldIds.length;
}
