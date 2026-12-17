import { describe, expect, it } from "bun:test";
import type { FormField } from "@convoform/db/src/schema";
import {
  type ViewerForm,
  buildEffectiveDesignForm,
  mergeFieldDraft,
} from "./designDraftOverlay";

function makeField(id: string, overrides: Partial<FormField> = {}): FormField {
  return {
    id,
    formId: "form-1",
    fieldName: id,
    fieldDescription: `${id} description`,
    fieldConfiguration: {
      inputType: "text",
      inputConfiguration: {},
    },
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...overrides,
  };
}

function makeForm(fields: FormField[]): ViewerForm {
  return {
    id: "form-1",
    welcomeScreenTitle: "Saved title",
    welcomeScreenMessage: "Saved message",
    welcomeScreenCTALabel: "Start",
    customEndScreenMessage: null,
    showCustomEndScreenMessage: false,
    endScreenCTAUrl: null,
    endScreenCTALabel: null,
    overview: "Saved overview",
    formFields: fields,
    formFieldsOrders: fields.map((field) => field.id),
  } as unknown as ViewerForm;
}

describe("design draft overlay", () => {
  it("merges inline description drafts before sheet edits", () => {
    expect(mergeFieldDraft(undefined, undefined)).toBeUndefined();
    expect(mergeFieldDraft("Inline copy", undefined)).toEqual({
      fieldDescription: "Inline copy",
    });
    expect(
      mergeFieldDraft("Inline copy", {
        fieldName: "Updated name",
        fieldDescription: "Sheet copy",
      }),
    ).toEqual({
      fieldName: "Updated name",
      fieldDescription: "Sheet copy",
    });
  });

  it("overlays unsaved copy, field edits, and order onto the saved draft", () => {
    const first = makeField("first");
    const second = makeField("second");
    const form = makeForm([first, second]);

    const effective = buildEffectiveDesignForm({
      form,
      formDraft: {
        welcomeScreenTitle: "Live title",
        showCustomEndScreenMessage: true,
        customEndScreenMessage: "Live ending",
      },
      fieldDescriptionDrafts: {
        first: "Inline question copy",
        deleted: "Should be ignored",
      },
      fieldDrafts: {
        first: {
          fieldName: "Renamed field",
          fieldConfiguration: {
            inputType: "rating",
            inputConfiguration: {
              maxRating: 5,
              requireConfirmation: false,
              iconType: "STAR",
            },
          },
        },
      },
      fieldOrderDraft: ["second"],
    });

    expect(effective.welcomeScreenTitle).toBe("Live title");
    expect(effective.showCustomEndScreenMessage).toBe(true);
    expect(effective.customEndScreenMessage).toBe("Live ending");
    expect(effective.formFields?.map((field) => field.id)).toEqual([
      "second",
      "first",
    ]);
    expect(effective.formFieldsOrders).toEqual(["second", "first"]);
    expect(effective.formFields?.[1]).toMatchObject({
      fieldName: "Renamed field",
      fieldDescription: "Inline question copy",
      fieldConfiguration: {
        inputType: "rating",
      },
    });
    // The saved form is never mutated.
    expect(form.formFields?.[0]).toBe(first);
  });

  it("lets an open field sheet override the inline description and restores it when cleared", () => {
    const form = makeForm([makeField("first")]);

    const withSheet = buildEffectiveDesignForm({
      form,
      formDraft: {},
      fieldDescriptionDrafts: { first: "Inline copy" },
      fieldDrafts: {
        first: {
          fieldName: "first",
          fieldDescription: "Sheet copy",
          fieldConfiguration: {
            inputType: "text",
            inputConfiguration: {},
          },
        },
      },
      fieldOrderDraft: null,
    });
    expect(withSheet.formFields?.[0]?.fieldDescription).toBe("Sheet copy");

    const afterCancel = buildEffectiveDesignForm({
      form,
      formDraft: {},
      fieldDescriptionDrafts: { first: "Inline copy" },
      fieldDrafts: {},
      fieldOrderDraft: null,
    });
    expect(afterCancel.formFields?.[0]?.fieldDescription).toBe("Inline copy");
  });
});
