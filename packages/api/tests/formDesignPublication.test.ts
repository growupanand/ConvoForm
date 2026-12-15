import { describe, expect, it, mock } from "bun:test";
import type { Form, FormField } from "@convoform/db/src/schema";
import {
  FORM_SECTIONS_ENUMS,
  type FormDesignTheme,
} from "@convoform/db/src/schema";
import { hashFormVersionSnapshot } from "@convoform/db/src/schema/formVersions/hash";
import { buildFormVersionSnapshot } from "@convoform/db/src/schema/formVersions/snapshot";
import { DEFAULT_FORM_LABEL_SETTINGS } from "@convoform/db/src/schema/forms/labelSettings";
import {
  getFormPublishState,
  getPublishedFormWithFields,
} from "../src/actions/form/formVersionHelpers";

function createForm(overrides: Partial<Form> = {}): Form {
  return {
    id: "form_1",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    name: "Contact form",
    overview: "Tell us about yourself",
    welcomeScreenTitle: "Welcome",
    welcomeScreenMessage: "Fill this in",
    welcomeScreenCTALabel: "Start",
    isPublished: true,
    publishedAt: new Date("2026-01-01T00:00:00.000Z"),
    userId: "user_1",
    organizationId: "org_1",
    isAIGenerated: false,
    showOrganizationName: false,
    organizationName: null,
    showOrganizationLogo: false,
    organizationLogoUrl: null,
    showCustomEndScreenMessage: false,
    customEndScreenMessage: null,
    formFieldsOrders: ["field_1"],
    endScreenCTAUrl: null,
    endScreenCTALabel: null,
    googleFormId: null,
    hiddenFields: [],
    answerCheckProvider: "none",
    labelSettings: DEFAULT_FORM_LABEL_SETTINGS,
    ...overrides,
  } as Form;
}

function createFields(): FormField[] {
  return [
    {
      id: "field_1",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      fieldName: "Name",
      fieldDescription: "Your name",
      fieldConfiguration: { inputType: "text", inputConfiguration: {} },
      formId: "form_1",
    },
  ];
}

function createDesign(theme: FormDesignTheme | null = null) {
  return {
    screenType: FORM_SECTIONS_ENUMS.defaultScreen,
    backgroundColor: "#FFFFFF",
    fontColor: "#111111",
    useDefaultDesign: true,
    theme,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  };
}

const blueTheme: FormDesignTheme = {
  buttonColor: "#2563EB",
  buttonTextColor: "#FFFFFF",
  accentColor: "#2563EB",
  cornerRadius: "default",
  presetId: null,
  brandColor: null,
};

describe("published design reads", () => {
  it("serves design from the published version snapshot", async () => {
    const formRow = createForm();
    const fields = createFields();
    const designs = [createDesign(blueTheme)];
    const snapshot = JSON.parse(
      JSON.stringify(buildFormVersionSnapshot(formRow, fields, designs)),
    );
    const liveDesigns = mock(async () => [
      { ...createDesign(null), backgroundColor: "#DRAFT" },
    ]);
    const db = {
      query: {
        form: {
          findFirst: mock(async () => ({
            ...formRow,
            formFields: fields,
          })),
        },
        formVersion: {
          findFirst: mock(async () => ({
            id: "version_1",
            snapshot,
            versionNumber: 1,
          })),
        },
        formDesign: { findMany: liveDesigns },
      },
    } as any;

    const result = await getPublishedFormWithFields(formRow.id, { db });

    expect(result?.formDesigns?.[0]?.theme?.buttonColor).toBe("#2563EB");
    expect(result?.formDesigns?.[0]?.backgroundColor).toBe("#FFFFFF");
    expect(liveDesigns).not.toHaveBeenCalled();
  });

  it("falls back to live design rows for legacy versions", async () => {
    const formRow = createForm();
    const fields = createFields();
    const snapshot = JSON.parse(
      JSON.stringify(buildFormVersionSnapshot(formRow, fields)),
    );
    const db = {
      query: {
        form: {
          findFirst: mock(async () => ({
            ...formRow,
            formFields: fields,
          })),
        },
        formVersion: {
          findFirst: mock(async () => ({
            id: "version_1",
            snapshot,
            versionNumber: 1,
          })),
        },
        formDesign: {
          findMany: mock(async () => [createDesign(blueTheme)]),
        },
      },
    } as any;

    const result = await getPublishedFormWithFields(formRow.id, { db });

    expect(result?.formDesigns?.[0]?.backgroundColor).toBe("#FFFFFF");
    expect(result?.formDesigns?.[0]?.theme?.buttonColor).toBe("#2563EB");
  });
});

describe("getFormPublishState with design", () => {
  function createCtx(designs: ReturnType<typeof createDesign>[]) {
    return {
      db: {
        query: {
          form: {
            findFirst: mock(async () => ({
              ...createForm(),
              formFields: createFields(),
              formDesigns: designs,
            })),
          },
          formVersion: {
            findFirst: mock(async () => ({
              id: "version_1",
              versionNumber: 1,
              publishedAt: new Date("2026-01-01T00:00:00.000Z"),
              publishedBy: "user_1",
              snapshotHash: hashFormVersionSnapshot(
                buildFormVersionSnapshot(createForm(), createFields(), [
                  createDesign(null),
                ]),
              ),
            })),
          },
        },
      } as any,
      orgId: "org_1",
    };
  }

  it("reports clean when design matches the published design", async () => {
    const state = await getFormPublishState(
      createCtx([createDesign(null)]),
      "form_1",
    );

    expect(state.hasUnpublishedChanges).toBe(false);
  });

  it("marks a design-only edit as unpublished and reverting makes it clean", async () => {
    const edited = await getFormPublishState(
      createCtx([createDesign(blueTheme)]),
      "form_1",
    );
    expect(edited.hasUnpublishedChanges).toBe(true);

    const reverted = await getFormPublishState(
      createCtx([createDesign(null)]),
      "form_1",
    );
    expect(reverted.hasUnpublishedChanges).toBe(false);
  });
});
