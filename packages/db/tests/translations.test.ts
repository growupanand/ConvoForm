import { describe, expect, it } from "bun:test";
import type { FieldConfiguration, FormField } from "../src/schema";
import { multipleChoiceInputConfigSchema } from "../src/schema/formFields/validation";
import type { TranslationForm } from "../src/schema/forms/translations";
import {
  applyTranslationsPatch,
  collectTranslatableStrings,
  createEmptyLanguageTranslation,
  getOptionKey,
  getTranslationStatus,
  getTranslationValue,
  hashSourceText,
  normalizeMultipleChoiceAnswer,
  pruneTranslations,
  remapOptionTranslationKeys,
  resolveFieldText,
  resolveFormText,
} from "../src/schema/forms/translations";

const form: TranslationForm = {
  welcomeScreenTitle: "Welcome",
  welcomeScreenMessage: "Tell us about yourself",
  welcomeScreenCTALabel: "Start",
  customEndScreenMessage: "Thanks!",
  endScreenCTALabel: "Done",
  organizationName: "Acme",
  showCustomEndScreenMessage: true,
  showOrganizationName: true,
  defaultLanguage: "en",
  enabledLanguages: ["hi"],
  translations: {
    hi: {
      form: {
        welcomeScreenTitle: "स्वागत है",
        welcomeScreenMessage: "",
        welcomeScreenCTALabel: "शुरू करें",
      },
      fields: {},
      sources: {},
    },
  },
};

function createField(
  config: FieldConfiguration = {
    inputType: "text",
    inputConfiguration: { placeholder: "Type your name" },
  },
): FormField {
  return {
    id: "field_1",
    createdAt: new Date(),
    updatedAt: new Date(),
    formId: "form_1",
    fieldName: "Full name",
    fieldDescription: "Your full legal name",
    fieldConfiguration: config,
  };
}

describe("translation helpers", () => {
  it("prefers an option id over its label", () => {
    expect(getOptionKey({ id: "opt_1", value: "Yes" })).toBe("opt_1");
    expect(getOptionKey({ value: "Yes" })).toBe("Yes");
  });

  it("resolves form text per string with default fallback", () => {
    const resolved = resolveFormText(form, "hi");

    expect(resolved.welcomeScreenTitle).toBe("स्वागत है");
    // Empty translation falls back.
    expect(resolved.welcomeScreenMessage).toBe("Tell us about yourself");
    expect(resolved.welcomeScreenCTALabel).toBe("शुरू करें");
    expect(resolved.customEndScreenMessage).toBe("Thanks!");
  });

  it("always returns the source text in the default language", () => {
    expect(resolveFormText(form, "en").welcomeScreenTitle).toBe("Welcome");
  });

  it("resolves field labels, options and child labels", () => {
    const choiceField = createField({
      inputType: "multipleChoice",
      inputConfiguration: {
        options: [
          { id: "opt_1", value: "Yes" },
          { id: "opt_2", value: "No" },
        ],
      },
    });
    const withTranslations = {
      ...form,
      translations: {
        hi: {
          ...createEmptyLanguageTranslation(),
          fields: {
            [choiceField.id]: {
              fieldName: "पूरा नाम",
              options: { opt_1: "हाँ" },
            },
          },
        },
      },
    };

    const resolved = resolveFieldText(withTranslations, "hi", choiceField);

    expect(resolved.fieldName).toBe("पूरा नाम");
    expect(resolved.fieldDescription).toBe("Your full legal name");
    expect(resolved.options).toEqual({ opt_1: "हाँ", opt_2: "No" });
  });

  it("hashes source text deterministically", () => {
    expect(hashSourceText("Hello")).toBe(hashSourceText("Hello"));
    expect(hashSourceText("Hello")).not.toBe(hashSourceText("Hello!"));
    expect(hashSourceText("नमस्ते")).toMatch(/^[a-f0-9]{8}$/);
  });

  it("marks missing, outdated and current translations", () => {
    const field = createField();
    const strings = collectTranslatableStrings(form, [field]);
    expect(strings.length).toBeGreaterThan(0);

    const initial = getTranslationStatus(form, [field], "hi");
    expect(initial.counts.missing).toBeGreaterThan(0);

    const patch = Object.fromEntries(
      strings.map((string) => [string.path, `translated: ${string.text}`]),
    );
    const block = applyTranslationsPatch({
      form,
      fields: [field],
      language: "hi",
      patch,
    });
    const translatedForm = {
      ...form,
      translations: { hi: block },
    };

    const current = getTranslationStatus(translatedForm, [field], "hi");
    expect(current.counts.missing).toBe(0);
    expect(current.counts.outdated).toBe(0);

    const editedForm = { ...translatedForm, welcomeScreenTitle: "Hello" };
    const outdated = getTranslationStatus(editedForm, [field], "hi");
    expect(outdated.byPath["form.welcomeScreenTitle"]).toBe("outdated");
  });

  it("reads back a stored translation by path", () => {
    const block = applyTranslationsPatch({
      form,
      fields: [createField()],
      language: "hi",
      patch: { "form.welcomeScreenTitle": "नमस्ते" },
    });
    const translatedForm = { ...form, translations: { hi: block } };

    expect(
      getTranslationValue(translatedForm, "hi", "form.welcomeScreenTitle"),
    ).toBe("नमस्ते");
  });

  it("prunes deleted fields and options but keeps disabled languages", () => {
    const choiceField = createField({
      inputType: "multipleChoice",
      inputConfiguration: {
        options: [
          { id: "opt_1", value: "Yes" },
          { id: "opt_2", value: "No" },
        ],
      },
    });
    const block = applyTranslationsPatch({
      form,
      fields: [choiceField],
      language: "hi",
      patch: {
        "form.welcomeScreenTitle": "नमस्ते",
        [`fields.${choiceField.id}.options.opt_1`]: "हाँ",
      },
    });
    // Simulate a field/option that was deleted after it was translated.
    block.fields.deleted_field = { fieldName: "पुराना" };
    block.fields[choiceField.id] = {
      ...block.fields[choiceField.id],
      options: {
        ...block.fields[choiceField.id]?.options,
        gone: "हटाया",
      },
    };

    const translations = pruneTranslations(
      {
        ...form,
        enabledLanguages: [],
        translations: { hi: block },
      },
      [choiceField],
    );

    expect(translations.hi?.fields[choiceField.id]?.options).toEqual({
      opt_1: "हाँ",
    });
    expect(translations.hi?.fields.deleted_field).toBeUndefined();
    // The language was disabled but its translation is preserved.
    expect(translations.hi?.form.welcomeScreenTitle).toBe("नमस्ते");
  });

  it("keeps an option translation when the option gains an id", () => {
    const fieldWithoutId = createField({
      inputType: "multipleChoice",
      inputConfiguration: {
        options: [{ value: "Yes" }, { value: "No" }],
      },
    });
    const block = applyTranslationsPatch({
      form,
      fields: [fieldWithoutId],
      language: "hi",
      patch: {
        [`fields.${fieldWithoutId.id}.options.Yes`]: "हाँ",
      },
    });
    const translatedForm = { ...form, translations: { hi: block } };

    const fieldWithId = createField({
      inputType: "multipleChoice",
      inputConfiguration: {
        options: [
          { id: "opt_1", value: "Yes" },
          { id: "opt_2", value: "No" },
        ],
      },
    });

    const remapped = remapOptionTranslationKeys(translatedForm.translations, [
      fieldWithId,
    ]);
    const translations = pruneTranslations(
      { ...translatedForm, translations: remapped },
      [fieldWithId],
    );

    expect(translations.hi?.fields[fieldWithId.id]?.options).toEqual({
      opt_1: "हाँ",
    });
    expect(
      translations.hi?.sources[`fields.${fieldWithId.id}.options.opt_1`],
    ).toBe(hashSourceText("Yes"));

    const status = getTranslationStatus(
      { ...translatedForm, translations },
      [fieldWithId],
      "hi",
    );
    expect(status.byPath[`fields.${fieldWithId.id}.options.opt_1`]).toBe("ok");
  });

  it("keeps an option translation when the label is renamed while gaining an id", () => {
    const previousField = createField({
      inputType: "multipleChoice",
      inputConfiguration: {
        options: [{ value: "Yes" }, { value: "No" }],
      },
    });
    const block = applyTranslationsPatch({
      form,
      fields: [previousField],
      language: "hi",
      patch: {
        [`fields.${previousField.id}.options.Yes`]: "हाँ",
      },
    });
    const translatedForm = { ...form, translations: { hi: block } };

    const nextField = createField({
      inputType: "multipleChoice",
      inputConfiguration: {
        options: [
          { id: "opt_1", value: "Yep" },
          { id: "opt_2", value: "No" },
        ],
      },
    });

    const remapped = remapOptionTranslationKeys(
      translatedForm.translations,
      [nextField],
      [previousField],
    );
    const translations = pruneTranslations(
      { ...translatedForm, translations: remapped },
      [nextField],
    );

    expect(translations.hi?.fields[nextField.id]?.options).toEqual({
      opt_1: "हाँ",
    });
    // The label changed, so the translation survives but needs review.
    const status = getTranslationStatus(
      { ...translatedForm, translations },
      [nextField],
      "hi",
    );
    expect(status.byPath[`fields.${nextField.id}.options.opt_1`]).toBe(
      "outdated",
    );
  });

  it("maps translated option labels back to canonical values", () => {
    const choiceField = createField({
      inputType: "multipleChoice",
      inputConfiguration: {
        options: [
          { id: "opt_1", value: "Yes" },
          { id: "opt_2", value: "No" },
          { id: "opt_3", value: "Maybe" },
        ],
        allowMultiple: true,
      },
    });
    const block = applyTranslationsPatch({
      form,
      fields: [choiceField],
      language: "hi",
      patch: {
        [`fields.${choiceField.id}.options.opt_1`]: "हाँ",
        [`fields.${choiceField.id}.options.opt_2`]: "नहीं",
      },
    });
    const translatedForm = { ...form, translations: { hi: block } };

    expect(
      normalizeMultipleChoiceAnswer(translatedForm, choiceField, "हाँ"),
    ).toBe("Yes");
    expect(
      normalizeMultipleChoiceAnswer(translatedForm, choiceField, "हाँ, नहीं"),
    ).toBe("Yes, No");
    // Free text / "Other" answers are untouched.
    expect(
      normalizeMultipleChoiceAnswer(translatedForm, choiceField, "कुछ और लिखा"),
    ).toBe("कुछ और लिखा");
  });

  it("resolves and collects the other option placeholder", () => {
    const choiceField = createField({
      inputType: "multipleChoice",
      inputConfiguration: {
        options: [
          { id: "opt_1", value: "Yes" },
          { id: "opt_2", value: "Other", isOther: true },
        ],
        otherPlaceholder: "Please tell us more",
      },
    });

    const strings = collectTranslatableStrings(form, [choiceField]);
    const placeholderString = strings.find(
      (string) => string.path === `fields.${choiceField.id}.placeholder`,
    );
    expect(placeholderString?.text).toBe("Please tell us more");
    expect(placeholderString?.maxLength).toBe(500);

    const block = applyTranslationsPatch({
      form,
      fields: [choiceField],
      language: "hi",
      patch: {
        [`fields.${choiceField.id}.placeholder`]: "कृपया बताएँ",
      },
    });
    const translatedForm = { ...form, translations: { hi: block } };

    expect(
      resolveFieldText(translatedForm, "hi", choiceField).placeholder,
    ).toBe("कृपया बताएँ");
    expect(
      resolveFieldText(translatedForm, "en", choiceField).placeholder,
    ).toBe("Please tell us more");
  });

  it("ignores the other placeholder when the other option is disabled", () => {
    const choiceField = createField({
      inputType: "multipleChoice",
      inputConfiguration: {
        options: [
          { id: "opt_1", value: "Yes" },
          { id: "opt_2", value: "No" },
        ],
        otherPlaceholder: "Please tell us more",
      },
    });

    expect(
      collectTranslatableStrings(form, [choiceField]).some(
        (string) => string.path === `fields.${choiceField.id}.placeholder`,
      ),
    ).toBe(false);
    expect(
      resolveFieldText(form, "en", choiceField).placeholder,
    ).toBeUndefined();
  });

  it("accepts choice options with and without an id", () => {
    expect(() =>
      multipleChoiceInputConfigSchema.parse({
        options: [{ value: "Yes" }, { id: "opt_2", value: "No" }],
        otherPlaceholder: "Please specify...",
      }),
    ).not.toThrow();
  });
});
