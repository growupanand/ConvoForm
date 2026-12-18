import { describe, expect, it } from "bun:test";
import type { Form, FormField } from "../src/schema";
import { DEFAULT_FORM_LABEL_SETTINGS, DEFAULT_FORM_TONE } from "../src/schema";
import { hashFormVersionSnapshot } from "../src/schema/formVersions/hash";
import {
  type FormVersionSnapshot,
  buildFormVersionSnapshot,
  formVersionSnapshotFormSchema,
} from "../src/schema/formVersions/snapshot";
import {
  MAX_FORM_TONE_CUSTOM_TEXT_LENGTH,
  formToneInputSchema,
  formToneSchema,
  getEffectiveFormTone,
} from "../src/schema/forms/tone";

function createForm(overrides: Partial<Form> = {}): Form {
  return {
    id: "form_1",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    name: "Contact form",
    overview: "Tell us about yourself",
    tone: DEFAULT_FORM_TONE,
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

function withoutTone(snapshot: FormVersionSnapshot): FormVersionSnapshot {
  const { tone: _tone, ...legacyForm } = snapshot.form;
  return {
    ...snapshot,
    form: legacyForm as unknown as FormVersionSnapshot["form"],
  };
}

describe("form tone schema", () => {
  it("defaults to the unchanged default tone", () => {
    expect(formToneSchema.parse({})).toEqual(DEFAULT_FORM_TONE);
    expect(getEffectiveFormTone(DEFAULT_FORM_TONE)).toBeNull();
    expect(getEffectiveFormTone(undefined)).toBeNull();
  });

  it("limits custom tone text to 100 characters and trims it", () => {
    const maxText = "x".repeat(MAX_FORM_TONE_CUSTOM_TEXT_LENGTH);
    expect(
      formToneInputSchema.parse({
        preset: "custom",
        customText: `  ${maxText}  `,
      }),
    ).toEqual({ preset: "custom", customText: maxText });

    expect(
      formToneInputSchema.safeParse({
        preset: "custom",
        customText: "x".repeat(MAX_FORM_TONE_CUSTOM_TEXT_LENGTH + 1),
      }).success,
    ).toBe(false);
  });

  it("requires custom instructions when custom is selected", () => {
    expect(
      formToneInputSchema.safeParse({
        preset: "custom",
        customText: "",
      }).success,
    ).toBe(false);
  });

  it("ignores stale custom text for presets and treats empty custom as default", () => {
    expect(
      getEffectiveFormTone({
        preset: "friendly",
        customText: "Old custom text",
      }),
    ).toEqual({ preset: "friendly", customText: "" });
    expect(
      getEffectiveFormTone({ preset: "custom", customText: "   " }),
    ).toBeNull();
  });
});

describe("form version tone compatibility", () => {
  it("hashes a legacy snapshot without tone exactly like a default-tone snapshot", () => {
    const draft = buildFormVersionSnapshot(createForm(), createFields());
    const legacy = withoutTone(draft);

    expect(hashFormVersionSnapshot(draft)).toBe(
      hashFormVersionSnapshot(legacy),
    );
  });

  it("does not change the hash when the default tone is explicit", () => {
    const baseline = buildFormVersionSnapshot(createForm(), createFields());
    const withDefault = buildFormVersionSnapshot(
      createForm({ tone: { preset: "default", customText: "" } }),
      createFields(),
    );

    expect(hashFormVersionSnapshot(withDefault)).toBe(
      hashFormVersionSnapshot(baseline),
    );
  });

  it("marks preset and custom tone changes as unpublished content changes", () => {
    const baseline = buildFormVersionSnapshot(createForm(), createFields());
    const friendly = buildFormVersionSnapshot(
      createForm({ tone: { preset: "friendly", customText: "" } }),
      createFields(),
    );
    const custom = buildFormVersionSnapshot(
      createForm({
        tone: { preset: "custom", customText: "Warm and encouraging" },
      }),
      createFields(),
    );

    expect(hashFormVersionSnapshot(friendly)).not.toBe(
      hashFormVersionSnapshot(baseline),
    );
    expect(hashFormVersionSnapshot(custom)).not.toBe(
      hashFormVersionSnapshot(friendly),
    );
    expect(
      hashFormVersionSnapshot(
        buildFormVersionSnapshot(
          createForm({
            tone: { preset: "friendly", customText: "Warm and encouraging" },
          }),
          createFields(),
        ),
      ),
    ).toBe(hashFormVersionSnapshot(friendly));
  });

  it("round-trips tone through the snapshot schema and defaults legacy snapshots", () => {
    const snapshot = buildFormVersionSnapshot(
      createForm({
        tone: { preset: "custom", customText: "Calm and direct" },
      }),
      createFields(),
    );
    expect(formVersionSnapshotFormSchema.parse(snapshot.form).tone).toEqual({
      preset: "custom",
      customText: "Calm and direct",
    });

    const legacy = withoutTone(snapshot);
    expect(formVersionSnapshotFormSchema.parse(legacy.form).tone).toEqual(
      DEFAULT_FORM_TONE,
    );
  });
});
