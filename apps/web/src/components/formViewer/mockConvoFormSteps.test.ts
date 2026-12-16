import { describe, expect, it } from "bun:test";
import type { FormField } from "@convoform/db/src/schema";

import {
  INITIAL_MOCK_CONVO_FORM_STATE,
  advanceMockConvoForm,
  getMockConvoFormProgress,
  getOrderedMockFields,
  initializeMockConvoForm,
  reconcileMockConvoForm,
  resetMockConvoForm,
  selectMockConvoFormField,
} from "./mockConvoFormSteps";

function makeField(id: string, fieldName = id): FormField {
  return {
    id,
    formId: "form-1",
    fieldName,
    fieldDescription: fieldName,
    fieldConfiguration: {
      inputType: "text",
      inputConfiguration: {},
    },
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
}

describe("getOrderedMockFields", () => {
  it("follows the saved field order", () => {
    const fields = [makeField("a"), makeField("b"), makeField("c")];

    expect(
      getOrderedMockFields({
        formFields: fields,
        formFieldsOrders: ["c", "a", "b"],
      }).map((field) => field.id),
    ).toEqual(["c", "a", "b"]);
  });

  it("appends fields missing from the saved order", () => {
    const fields = [makeField("a"), makeField("b"), makeField("c")];

    expect(
      getOrderedMockFields({
        formFields: fields,
        formFieldsOrders: ["b"],
      }).map((field) => field.id),
    ).toEqual(["b", "a", "c"]);
  });

  it("ignores unknown ids in the saved order", () => {
    const fields = [makeField("a"), makeField("b")];

    expect(
      getOrderedMockFields({
        formFields: fields,
        formFieldsOrders: ["missing", "a", "b"],
      }).map((field) => field.id),
    ).toEqual(["a", "b"]);
  });
});

describe("mock convo form step logic", () => {
  const fieldIds = ["field-1", "field-2", "field-3"];

  it("starts on the first field", () => {
    expect(initializeMockConvoForm(fieldIds)).toEqual({
      status: "inProgress",
      currentFieldId: "field-1",
    });
  });

  it("stays idle when there are no fields", () => {
    expect(initializeMockConvoForm([])).toEqual(INITIAL_MOCK_CONVO_FORM_STATE);
  });

  it("submitting an answer advances to the next field", () => {
    const state = { status: "inProgress" as const, currentFieldId: "field-1" };

    expect(advanceMockConvoForm(state, fieldIds)).toEqual({
      status: "inProgress",
      currentFieldId: "field-2",
    });
  });

  it("submitting the last answer completes the preview", () => {
    const state = { status: "inProgress" as const, currentFieldId: "field-3" };

    expect(advanceMockConvoForm(state, fieldIds)).toEqual({
      status: "completed",
      currentFieldId: null,
    });
  });

  it("ignores submits while idle", () => {
    expect(
      advanceMockConvoForm(INITIAL_MOCK_CONVO_FORM_STATE, fieldIds),
    ).toEqual(INITIAL_MOCK_CONVO_FORM_STATE);
  });

  it("can jump directly to any field from another state", () => {
    const completed = { status: "completed" as const, currentFieldId: null };

    expect(selectMockConvoFormField(completed, "field-2", fieldIds)).toEqual({
      status: "inProgress",
      currentFieldId: "field-2",
    });
  });

  it("ignores jumps to fields that no longer exist", () => {
    const state = { status: "inProgress" as const, currentFieldId: "field-1" };

    expect(selectMockConvoFormField(state, "deleted", fieldIds)).toBe(state);
  });

  it("resets back to idle", () => {
    expect(resetMockConvoForm()).toEqual(INITIAL_MOCK_CONVO_FORM_STATE);
  });

  it("keeps the current field when the draft fields update", () => {
    const state = { status: "inProgress" as const, currentFieldId: "field-2" };

    expect(reconcileMockConvoForm(state, fieldIds)).toBe(state);
  });

  it("falls back to the first field when the current field is deleted", () => {
    const state = { status: "inProgress" as const, currentFieldId: "field-2" };

    expect(reconcileMockConvoForm(state, ["field-1", "field-3"])).toEqual({
      status: "inProgress",
      currentFieldId: "field-1",
    });
  });

  it("computes progress from the current step", () => {
    expect(
      getMockConvoFormProgress(
        { status: "inProgress", currentFieldId: "field-1" },
        fieldIds,
      ),
    ).toBe(0);
    expect(
      getMockConvoFormProgress(
        { status: "inProgress", currentFieldId: "field-2" },
        fieldIds,
      ),
    ).toBeCloseTo(1 / 3);
    expect(
      getMockConvoFormProgress(
        { status: "completed", currentFieldId: null },
        fieldIds,
      ),
    ).toBe(1);
    expect(
      getMockConvoFormProgress(INITIAL_MOCK_CONVO_FORM_STATE, fieldIds),
    ).toBe(0);
  });
});
