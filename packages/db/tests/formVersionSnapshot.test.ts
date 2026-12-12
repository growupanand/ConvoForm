import { describe, expect, it } from "bun:test";
import type { Form, FormField } from "../src/schema";
import { hashFormVersionSnapshot } from "../src/schema/formVersions/hash";
import { buildFormVersionSnapshot } from "../src/schema/formVersions/snapshot";
import { DEFAULT_FORM_LABEL_SETTINGS } from "../src/schema/forms/labelSettings";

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
    formFieldsOrders: ["field_1", "field_2"],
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
      fieldConfiguration: {
        inputType: "text",
        inputConfiguration: {},
      },
      formId: "form_1",
    },
    {
      id: "field_2",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      fieldName: "Email",
      fieldDescription: "Your email",
      fieldConfiguration: {
        inputType: "text",
        inputConfiguration: {},
      },
      formId: "form_1",
    },
  ];
}

describe("form version snapshots", () => {
  it("stores fields in the form's declared order", () => {
    const snapshot = buildFormVersionSnapshot(
      createForm({ formFieldsOrders: ["field_2", "field_1"] }),
      createFields(),
    );

    expect(snapshot.formFields.map((field) => field.id)).toEqual([
      "field_2",
      "field_1",
    ]);
    expect(snapshot.form.formFieldsOrders).toEqual(["field_2", "field_1"]);
  });

  it("does not include field changes made after the snapshot", () => {
    const snapshot = buildFormVersionSnapshot(createForm(), createFields());
    const editedFields = createFields().map((field) =>
      field.id === "field_1" ? { ...field, fieldName: "Full name" } : field,
    );

    expect(snapshot.formFields[0]?.fieldName).toBe("Name");
    expect(editedFields[0]?.fieldName).toBe("Full name");
  });

  it("hashes the same content identically regardless of timestamp changes", () => {
    const first = buildFormVersionSnapshot(createForm(), createFields());
    const second = buildFormVersionSnapshot(
      createForm({
        createdAt: new Date("2026-02-01T00:00:00.000Z"),
        updatedAt: new Date("2026-02-01T00:00:00.000Z"),
        publishedAt: new Date("2026-02-01T00:00:00.000Z"),
      }),
      createFields(),
    );

    expect(hashFormVersionSnapshot(first)).toBe(
      hashFormVersionSnapshot(second),
    );
  });

  it("ignores field timestamps when hashing", () => {
    const baseline = buildFormVersionSnapshot(createForm(), createFields());
    const touchedFields = createFields().map((field) => ({
      ...field,
      updatedAt: new Date("2026-03-01T00:00:00.000Z"),
    }));
    const touched = buildFormVersionSnapshot(createForm(), touchedFields);

    expect(hashFormVersionSnapshot(touched)).toBe(
      hashFormVersionSnapshot(baseline),
    );
  });

  it("marks reordered fields as a content change", () => {
    const first = buildFormVersionSnapshot(createForm(), createFields());
    const reordered = buildFormVersionSnapshot(
      createForm({ formFieldsOrders: ["field_2", "field_1"] }),
      createFields(),
    );

    expect(hashFormVersionSnapshot(first)).not.toBe(
      hashFormVersionSnapshot(reordered),
    );
  });

  it("marks field edits and form settings edits as content changes", () => {
    const fields = createFields();
    const baseline = buildFormVersionSnapshot(createForm(), fields);

    const editedFields = fields.map((field) =>
      field.id === "field_1" ? { ...field, fieldName: "Full name" } : field,
    );
    expect(
      hashFormVersionSnapshot(
        buildFormVersionSnapshot(createForm(), editedFields),
      ),
    ).not.toBe(hashFormVersionSnapshot(baseline));

    expect(
      hashFormVersionSnapshot(
        buildFormVersionSnapshot(
          createForm({ welcomeScreenTitle: "Hello" }),
          fields,
        ),
      ),
    ).not.toBe(hashFormVersionSnapshot(baseline));
  });

  it("reads clean again after an edit is reverted", () => {
    const fields = createFields();
    const baselineHash = hashFormVersionSnapshot(
      buildFormVersionSnapshot(createForm(), fields),
    );
    const editedFields = fields.map((field) =>
      field.id === "field_1" ? { ...field, fieldName: "Full name" } : field,
    );
    const editedHash = hashFormVersionSnapshot(
      buildFormVersionSnapshot(createForm(), editedFields),
    );

    const revertedHash = hashFormVersionSnapshot(
      buildFormVersionSnapshot(createForm(), createFields()),
    );

    expect(editedHash).not.toBe(baselineHash);
    expect(revertedHash).toBe(baselineHash);
  });

  it("includes repeatable group configuration in the snapshot and hash", () => {
    const groupField: FormField = {
      id: "field_group",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      fieldName: "Referral contacts",
      fieldDescription: "Add the people you are referring",
      fieldConfiguration: {
        inputType: "repeatableGroup",
        inputConfiguration: {
          childFields: [
            { name: "Name", inputType: "text" },
            { name: "Email", inputType: "email" },
          ],
          minEntries: 1,
          maxEntries: 4,
        },
      },
      formId: "form_1",
    };
    const formWithGroup = createForm({
      formFieldsOrders: [groupField.id],
    });

    const snapshot = buildFormVersionSnapshot(formWithGroup, [groupField]);
    expect(snapshot.formFields[0]?.fieldConfiguration).toEqual(
      groupField.fieldConfiguration,
    );

    const editedGroupField: FormField = {
      ...groupField,
      fieldConfiguration: {
        inputType: "repeatableGroup",
        inputConfiguration: {
          ...groupField.fieldConfiguration.inputConfiguration,
          maxEntries: 6,
        },
      },
    };

    expect(
      hashFormVersionSnapshot(
        buildFormVersionSnapshot(formWithGroup, [editedGroupField]),
      ),
    ).not.toBe(hashFormVersionSnapshot(snapshot));
  });

  it("includes video configuration in the snapshot and hash", () => {
    const videoField: FormField = {
      id: "field_video",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      fieldName: "Intro video",
      fieldDescription: "Record a short introduction",
      fieldConfiguration: {
        inputType: "video",
        inputConfiguration: {
          helpText: "Keep it under a minute",
          maxDurationSeconds: 60,
          camera: "choice",
          allowGalleryUpload: false,
          quality: "standard",
        },
      },
      formId: "form_1",
    };
    const formWithVideo = createForm({
      formFieldsOrders: [videoField.id],
    });

    const snapshot = buildFormVersionSnapshot(formWithVideo, [videoField]);
    expect(snapshot.formFields[0]?.fieldConfiguration).toEqual(
      videoField.fieldConfiguration,
    );

    const editedVideoField: FormField = {
      ...videoField,
      fieldConfiguration: {
        inputType: "video",
        inputConfiguration: {
          helpText: "Keep it under a minute",
          maxDurationSeconds: 120,
          camera: "choice",
          allowGalleryUpload: false,
          quality: "standard",
        },
      },
    };

    expect(
      hashFormVersionSnapshot(
        buildFormVersionSnapshot(formWithVideo, [editedVideoField]),
      ),
    ).not.toBe(hashFormVersionSnapshot(snapshot));
  });
});
