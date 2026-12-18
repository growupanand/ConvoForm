import { describe, expect, it, mock } from "bun:test";
import type { Form, FormField } from "@convoform/db/src/schema";
import { buildFormVersionSnapshot } from "@convoform/db/src/schema/formVersions/snapshot";
import { DEFAULT_FORM_LABEL_SETTINGS } from "@convoform/db/src/schema/forms/labelSettings";
import {
  getFormForConversation,
  getPublishedFormWithFields,
  materializeFormVersion,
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

function createFields(name = "Name"): FormField[] {
  return [
    {
      id: "field_1",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      fieldName: name,
      fieldDescription: "Your name",
      fieldConfiguration: { inputType: "text", inputConfiguration: {} },
      formId: "form_1",
    },
  ];
}

function createVersion(formRow: Form, fields: FormField[]) {
  // JSON round-trip mimics a jsonb column read: Date values come back as
  // strings.
  const snapshot = JSON.parse(
    JSON.stringify(buildFormVersionSnapshot(formRow, fields)),
  ) as ReturnType<typeof buildFormVersionSnapshot>;
  return {
    id: "version_1",
    formId: formRow.id,
    versionNumber: 1,
    publishedAt: new Date("2026-01-01T00:00:00.000Z"),
    publishedBy: "user_1",
    snapshot,
    snapshotHash: "hash",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  };
}

function createDb({
  formRow,
  liveFields,
  version,
  liveDesigns = [],
}: {
  formRow: Form | undefined;
  liveFields: FormField[];
  version?: ReturnType<typeof createVersion>;
  liveDesigns?: unknown[];
}) {
  const formFindFirst = mock(async () =>
    formRow ? { ...formRow, formFields: liveFields } : undefined,
  );
  const formDesignFindMany = mock(async () => liveDesigns);

  return {
    query: {
      form: { findFirst: formFindFirst },
      formVersion: { findFirst: mock(async () => version) },
      formDesign: { findMany: formDesignFindMany },
    },
    formDesignFindMany,
  } as any;
}

describe("published form reads", () => {
  it("serves the latest version instead of the draft", async () => {
    const publishedForm = createForm({ name: "Published name" });
    const version = createVersion(
      publishedForm,
      createFields("Published name"),
    );
    const liveForm = createForm({ name: "Draft name" });
    const db = createDb({
      formRow: liveForm,
      liveFields: createFields("Draft name"),
      version,
    });

    const result = await getPublishedFormWithFields(liveForm.id, { db });

    expect(result?.name).toBe("Published name");
    expect(result?.formFields[0]?.fieldName).toBe("Published name");
    expect(result?.formFields[0]?.createdAt).toBeInstanceOf(Date);
    expect(result?.formVersionId).toBe("version_1");
  });

  it("does not serve a closed form", async () => {
    const closedForm = createForm({ isPublished: false });
    const db = createDb({
      formRow: closedForm,
      liveFields: createFields(),
    });

    expect(await getPublishedFormWithFields(closedForm.id, { db })).toBe(
      undefined,
    );
  });

  it("falls back to live rows for an open form without versions", async () => {
    const liveForm = createForm({ name: "Live name" });
    const db = createDb({
      formRow: liveForm,
      liveFields: createFields("Live field"),
    });

    const result = await getPublishedFormWithFields(liveForm.id, { db });

    expect(result?.name).toBe("Live name");
    expect(result?.formFields[0]?.fieldName).toBe("Live field");
    expect(result?.formVersionId).toBeNull();
  });

  it("never inherits draft language settings from a legacy version", () => {
    const legacyVersion = createVersion(createForm(), createFields());
    const liveForm = createForm({
      defaultLanguage: "hi",
      enabledLanguages: ["en"],
      translations: {
        en: {
          form: { welcomeScreenTitle: "Welcome in English" },
          fields: {},
          sources: {},
        },
      },
    });

    const result = materializeFormVersion(liveForm, legacyVersion);

    expect(result.defaultLanguage).toBe("en");
    expect(result.enabledLanguages).toEqual([]);
    expect(result.translations).toEqual({});
  });

  it("never inherits draft tone from a legacy version", () => {
    const version = createVersion(createForm(), createFields());
    const { tone: _tone, ...legacyForm } = version.snapshot.form;
    const legacyVersion = {
      ...version,
      snapshot: {
        ...version.snapshot,
        form: legacyForm as typeof version.snapshot.form,
      },
    };
    const liveForm = createForm({
      tone: { preset: "playful", customText: "" },
    });

    const result = materializeFormVersion(liveForm, legacyVersion);

    expect(result.tone).toEqual({ preset: "default", customText: "" });
  });

  it("serves tone snapshotted with the version", () => {
    const publishedForm = createForm({
      tone: { preset: "custom", customText: "Calm and encouraging" },
    });
    const version = createVersion(publishedForm, createFields());
    const result = materializeFormVersion(
      createForm({ tone: { preset: "friendly", customText: "" } }),
      version,
    );

    expect(result.tone).toEqual({
      preset: "custom",
      customText: "Calm and encouraging",
    });
  });

  it("serves language settings that were snapshotted with the version", () => {
    const publishedForm = createForm({
      enabledLanguages: ["hi"],
      translations: {
        hi: {
          form: { welcomeScreenTitle: "स्वागत है" },
          fields: {},
          sources: {},
        },
      },
    });
    const version = createVersion(publishedForm, createFields());
    const result = materializeFormVersion(createForm(), version);

    expect(result.enabledLanguages).toEqual(["hi"]);
    expect(result.translations.hi?.form.welcomeScreenTitle).toBe("स्वागत है");
  });

  it("keeps a pinned conversation on its version after the draft changes", async () => {
    const publishedForm = createForm({ name: "Published name" });
    const version = createVersion(
      publishedForm,
      createFields("Published name"),
    );
    const liveForm = createForm({ name: "Draft name" });
    const db = createDb({
      formRow: liveForm,
      liveFields: createFields("Draft name"),
      version,
    });

    const result = await getFormForConversation(
      {
        formId: liveForm.id,
        formVersionId: "version_1",
        metaData: {},
      },
      { db },
    );

    expect(result?.name).toBe("Published name");
    expect(result?.formFields[0]?.fieldName).toBe("Published name");
  });

  it("falls back to live design rows for a pinned legacy version", async () => {
    const publishedForm = createForm();
    const version = createVersion(publishedForm, createFields());
    const db = createDb({
      formRow: createForm(),
      liveFields: createFields(),
      version,
      liveDesigns: [
        {
          screenType: "default-screen",
          backgroundColor: "#FFFFFF",
          fontColor: "#111111",
          useDefaultDesign: true,
          theme: {
            buttonColor: "#2563EB",
            buttonTextColor: "#FFFFFF",
            accentColor: "#2563EB",
            cornerRadius: "default",
            presetId: null,
            brandColor: null,
          },
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
        },
      ],
    });

    const result = await getFormForConversation(
      {
        formId: publishedForm.id,
        formVersionId: "version_1",
        metaData: {},
      },
      { db },
    );

    expect(result?.formDesigns?.[0]?.theme?.buttonColor).toBe("#2563EB");
  });

  it("uses the latest published version for pre-versioning conversations", async () => {
    const publishedForm = createForm({ name: "Published name" });
    const version = createVersion(
      publishedForm,
      createFields("Published name"),
    );
    const liveForm = createForm({ name: "Draft name" });
    const db = createDb({
      formRow: liveForm,
      liveFields: createFields("Draft name"),
      version,
    });

    const result = await getFormForConversation(
      {
        formId: liveForm.id,
        formVersionId: null,
        metaData: {},
      },
      { db },
    );

    expect(result?.name).toBe("Published name");
    expect(result?.formFields[0]?.fieldName).toBe("Published name");
  });

  it("keeps owner-preview conversations on the draft", async () => {
    const publishedForm = createForm({ name: "Published name" });
    const version = createVersion(
      publishedForm,
      createFields("Published name"),
    );
    const liveForm = createForm({ name: "Draft name" });
    const db = createDb({
      formRow: liveForm,
      liveFields: createFields("Draft name"),
      version,
    });

    const result = await getFormForConversation(
      {
        formId: liveForm.id,
        formVersionId: null,
        metaData: { isOwnerPreview: true },
      },
      { db },
    );

    expect(result?.name).toBe("Draft name");
    expect(result?.formFields[0]?.fieldName).toBe("Draft name");
  });
});
