import { describe, expect, it } from "bun:test";
import type { Form, FormField } from "../src/schema";
import { hashFormVersionSnapshot } from "../src/schema/formVersions/hash";
import {
  type FormVersionSnapshot,
  buildFormVersionSnapshot,
  formVersionSnapshotFormSchema,
} from "../src/schema/formVersions/snapshot";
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
      fieldConfiguration: {
        inputType: "text",
        inputConfiguration: {},
      },
      formId: "form_1",
    },
  ];
}

function withoutLanguageSettings(
  snapshot: FormVersionSnapshot,
): FormVersionSnapshot {
  const {
    defaultLanguage: _defaultLanguage,
    enabledLanguages: _enabledLanguages,
    translations: _translations,
    ...legacyForm
  } = snapshot.form;

  return {
    ...snapshot,
    form: legacyForm as unknown as FormVersionSnapshot["form"],
  };
}

describe("form version language compatibility", () => {
  it("hashes a legacy snapshot exactly like a new default-language snapshot", () => {
    const draft = buildFormVersionSnapshot(createForm(), createFields());
    const legacy = withoutLanguageSettings(draft);

    expect(hashFormVersionSnapshot(draft)).toBe(
      hashFormVersionSnapshot(legacy),
    );
  });

  it("does not change the hash when the migration defaults are explicitly set", () => {
    const legacy = withoutLanguageSettings(
      buildFormVersionSnapshot(createForm(), createFields()),
    );
    const withDefaults = buildFormVersionSnapshot(
      createForm({
        defaultLanguage: "en",
        enabledLanguages: [],
        translations: {},
      }),
      createFields(),
    );

    expect(hashFormVersionSnapshot(withDefaults)).toBe(
      hashFormVersionSnapshot(legacy),
    );
  });

  it("changes the hash when a language is enabled", () => {
    const baseline = buildFormVersionSnapshot(createForm(), createFields());
    const withHindi = buildFormVersionSnapshot(
      createForm({ enabledLanguages: ["hi"] }),
      createFields(),
    );

    expect(hashFormVersionSnapshot(withHindi)).not.toBe(
      hashFormVersionSnapshot(baseline),
    );
  });

  it("changes the hash when content is translated", () => {
    const baseline = buildFormVersionSnapshot(createForm(), createFields());
    const translated = buildFormVersionSnapshot(
      createForm({
        enabledLanguages: ["hi"],
        translations: {
          hi: {
            form: { welcomeScreenTitle: "स्वागत है" },
            fields: {},
            sources: {},
          },
        },
      }),
      createFields(),
    );

    expect(hashFormVersionSnapshot(translated)).not.toBe(
      hashFormVersionSnapshot(baseline),
    );
  });

  it("parses snapshots written before language support", () => {
    const legacy = withoutLanguageSettings(
      buildFormVersionSnapshot(createForm(), createFields()),
    );

    const parsed = formVersionSnapshotFormSchema.parse(legacy.form);
    expect(parsed.defaultLanguage).toBe("en");
    expect(parsed.enabledLanguages).toEqual([]);
    expect(parsed.translations).toEqual({});
  });

  it("round-trips translations through the snapshot schema", () => {
    const snapshot = buildFormVersionSnapshot(
      createForm({
        enabledLanguages: ["hi"],
        translations: {
          hi: {
            form: { welcomeScreenTitle: "स्वागत है" },
            fields: {},
            sources: { "form.welcomeScreenTitle": "abc12345" },
          },
        },
      }),
      createFields(),
    );

    const parsed = formVersionSnapshotFormSchema.parse(snapshot.form);
    expect(parsed.translations.hi?.form.welcomeScreenTitle).toBe("स्वागत है");
    expect(parsed.translations.hi?.sources["form.welcomeScreenTitle"]).toBe(
      "abc12345",
    );
  });
});
