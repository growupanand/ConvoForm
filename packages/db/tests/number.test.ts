import { describe, expect, it } from "bun:test";
import type { FormField } from "../src/schema";
import {
  INPUT_TYPES,
  INPUT_TYPES_MAP,
  fieldConfigurationSchema,
  numberFieldConfigurationSchema,
} from "../src/schema";
import {
  NUMBER_INPUT_MAX_LENGTH,
  canDecreaseNumber,
  canIncreaseNumber,
  formatNumberValue,
  formatNumberWithAffixes,
  getNumberSampleAnswer,
  getNumberSliderValue,
  getNumberStepStartValue,
  isAllowedNumberDraft,
  normalizeNumberPastedText,
  normalizeNumberTyping,
  numberInputConfigSchema,
  parseNumberDraft,
  stepNumberValue,
  toggleNumberSignText,
  validateNumberAnswer,
} from "../src/schema/formFields/number";
import {
  applyTranslationsPatch,
  collectTranslatableStrings,
  resolveFieldText,
} from "../src/schema/forms/translations";

const defaultConfig = {
  allowDecimals: false,
  showSlider: false,
};

describe("number input config", () => {
  it("fills the defaults", () => {
    const parsed = numberInputConfigSchema.parse({});
    expect(parsed.allowDecimals).toBe(false);
    expect(parsed.showSlider).toBe(false);
    expect(parsed.step).toBeUndefined();
    expect(parsed.min).toBeUndefined();
    expect(parsed.max).toBeUndefined();
  });

  it("accepts decimals and a full configuration when decimals are allowed", () => {
    const result = numberInputConfigSchema.safeParse({
      placeholder: " Budget ",
      min: 0.5,
      max: 100.25,
      step: 0.25,
      allowDecimals: true,
      showSlider: true,
      prefix: " ₹ ",
      suffix: " yrs ",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.placeholder).toBe("Budget");
      expect(result.data.prefix).toBe("₹");
      expect(result.data.suffix).toBe("yrs");
      expect(result.data.step).toBe(0.25);
    }
  });

  it("rejects min >= max with an error on max", () => {
    const equal = numberInputConfigSchema.safeParse({ min: 5, max: 5 });
    expect(equal.success).toBe(false);
    if (!equal.success) {
      expect(equal.error.issues[0]?.path).toEqual(["max"]);
      expect(equal.error.issues[0]?.message).toBe(
        "Max must be greater than min",
      );
    }

    const greater = numberInputConfigSchema.safeParse({ min: 10, max: 5 });
    expect(greater.success).toBe(false);
  });

  it("rejects decimal bounds and steps when decimals are off", () => {
    for (const key of ["min", "max", "step"] as const) {
      const result = numberInputConfigSchema.safeParse({
        [key]: 1.5,
        allowDecimals: false,
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.path).toEqual([key]);
        expect(result.error.issues[0]?.message).toBe(
          "Use whole numbers or allow decimals",
        );
      }
    }
  });

  it("rejects non-positive or non-finite steps", () => {
    expect(numberInputConfigSchema.safeParse({ step: 0 }).success).toBe(false);
    expect(numberInputConfigSchema.safeParse({ step: -1 }).success).toBe(false);
    expect(
      numberInputConfigSchema.safeParse({ step: Number.POSITIVE_INFINITY })
        .success,
    ).toBe(false);
    expect(numberInputConfigSchema.safeParse({ min: Number.NaN }).success).toBe(
      false,
    );
  });

  it("limits placeholder and affix length", () => {
    expect(
      numberInputConfigSchema.safeParse({ placeholder: "x".repeat(101) })
        .success,
    ).toBe(false);
    expect(
      numberInputConfigSchema.safeParse({ prefix: "x".repeat(13) }).success,
    ).toBe(false);
    expect(
      numberInputConfigSchema.safeParse({ suffix: "x".repeat(13) }).success,
    ).toBe(false);
  });

  it("is part of the field configuration union and is save-exact", () => {
    expect(INPUT_TYPES).toContain("number");
    expect(INPUT_TYPES_MAP.number).toEqual({
      name: "Number",
      description: "Respondent enters a number",
      saveExactValue: true,
    });

    const parsed = numberFieldConfigurationSchema.parse({
      inputType: "number",
      inputConfiguration: {},
    });
    expect(parsed.inputConfiguration.allowDecimals).toBe(false);

    expect(
      fieldConfigurationSchema.safeParse({
        inputType: "number",
        inputConfiguration: { min: 0, max: 10, allowDecimals: false },
      }).success,
    ).toBe(true);
  });
});

describe("validateNumberAnswer", () => {
  it("requires a value by default but can skip optional empty answers", () => {
    expect(validateNumberAnswer("", defaultConfig)).toEqual({
      isValid: false,
      answer: "",
      errorCode: "required",
    });
    expect(validateNumberAnswer("   ", defaultConfig).errorCode).toBe(
      "required",
    );
    expect(
      validateNumberAnswer("", defaultConfig, { required: false }),
    ).toEqual({
      isValid: true,
      answer: "",
      errorCode: null,
    });
  });

  it("canonicalizes valid numeric strings", () => {
    const cases: Array<[string, string]> = [
      ["007", "7"],
      ["12.", "12"],
      ["-0.", "0"],
      ["-0", "0"],
      [".5", "0.5"],
      ["1.50", "1.5"],
      ["+42", "42"],
    ];

    for (const [input, expected] of cases) {
      const result = validateNumberAnswer(input, {
        ...defaultConfig,
        allowDecimals: true,
      });
      expect(result).toEqual({
        isValid: true,
        answer: expected,
        errorCode: null,
      });
    }
  });

  it("rejects non-numeric, hex, exponent, and non-finite values", () => {
    for (const input of [
      "abc",
      "1.2.3",
      "0x10",
      "1e3",
      "NaN",
      "Infinity",
      "-",
      ".",
      "1--2",
      "12a34",
    ]) {
      const result = validateNumberAnswer(input, defaultConfig);
      expect(result.isValid).toBe(false);
      expect(result.errorCode).toBe("notANumber");
    }

    expect(
      validateNumberAnswer(
        "9".repeat(NUMBER_INPUT_MAX_LENGTH + 1),
        defaultConfig,
      ).errorCode,
    ).toBe("notANumber");
  });

  it("rejects decimals when decimals are off", () => {
    for (const input of ["12.5", ".5", "1,5"]) {
      const result = validateNumberAnswer(input, defaultConfig);
      expect(result.isValid).toBe(false);
      expect(result.errorCode).toBe("wholeNumber");
    }

    // A trailing decimal point with no fraction canonicalizes to a whole number.
    expect(validateNumberAnswer("12.", defaultConfig)).toEqual({
      isValid: true,
      answer: "12",
      errorCode: null,
    });
  });

  it("normalizes comma decimal separators when decimals are allowed", () => {
    expect(
      validateNumberAnswer("1,5", {
        ...defaultConfig,
        allowDecimals: true,
      }).answer,
    ).toBe("1.5");
    expect(
      validateNumberAnswer("12,25", {
        ...defaultConfig,
        allowDecimals: true,
      }).answer,
    ).toBe("12.25");
  });

  it("treats leading-zero comma values as decimals, not thousands grouping", () => {
    const decimalConfig = { ...defaultConfig, allowDecimals: true };

    expect(validateNumberAnswer("0,125", decimalConfig)).toEqual({
      isValid: true,
      answer: "0.125",
      errorCode: null,
    });
    expect(validateNumberAnswer("0,125", defaultConfig).errorCode).toBe(
      "wholeNumber",
    );
    expect(validateNumberAnswer("1,250", decimalConfig)).toEqual({
      isValid: true,
      answer: "1250",
      errorCode: null,
    });
    expect(validateNumberAnswer("1,250", defaultConfig).answer).toBe("1250");
    expect(normalizeNumberPastedText("0,125")).toBe("0.125");
    expect(normalizeNumberPastedText("1,250")).toBe("1250");
  });

  it("accepts all-zero fractional parts on whole-number fields", () => {
    const cases: Array<[string, string]> = [
      ["1.0", "1"],
      ["12.00", "12"],
      ["-1.0", "-1"],
      ["0.00", "0"],
    ];

    for (const [input, expected] of cases) {
      expect(validateNumberAnswer(input, defaultConfig)).toEqual({
        isValid: true,
        answer: expected,
        errorCode: null,
      });
    }

    expect(validateNumberAnswer("1.50", defaultConfig).errorCode).toBe(
      "wholeNumber",
    );
    expect(
      validateNumberAnswer("1.050", {
        ...defaultConfig,
        allowDecimals: true,
      }).answer,
    ).toBe("1.05");
  });

  it("normalizes Unicode digits and minus signs", () => {
    const config = { ...defaultConfig, min: -100, max: 100 };
    expect(validateNumberAnswer("٢٥", config).answer).toBe("25");
    expect(validateNumberAnswer("२५", config).answer).toBe("25");
    expect(validateNumberAnswer("２５", config).answer).toBe("25");
    expect(validateNumberAnswer("−5", config).answer).toBe("-5");
  });

  it("normalizes pasted currency, spaces, units and grouping", () => {
    const config = {
      ...defaultConfig,
      prefix: "₹",
      suffix: "yrs",
    };
    const decimalConfig = { ...config, allowDecimals: true };
    expect(validateNumberAnswer("₹1,250", config).answer).toBe("1250");
    expect(validateNumberAnswer("$500", config).answer).toBe("500");
    expect(validateNumberAnswer("25 yrs", config).answer).toBe("25");
    expect(validateNumberAnswer("1 250", config).answer).toBe("1250");
    expect(validateNumberAnswer("1,250.50", decimalConfig).answer).toBe(
      "1250.5",
    );
    expect(validateNumberAnswer("-₹500", config).answer).toBe("-500");
    expect(normalizeNumberPastedText("25 yrs", {})).toBe("25");
  });

  it("enforces min and max inclusively with the right error codes", () => {
    const bounded = {
      ...defaultConfig,
      min: 10,
      max: 20,
    };
    expect(validateNumberAnswer("10", bounded).isValid).toBe(true);
    expect(validateNumberAnswer("20", bounded).isValid).toBe(true);

    const below = validateNumberAnswer("5", bounded);
    expect(below.isValid).toBe(false);
    expect(below.errorCode).toBe("between");

    const above = validateNumberAnswer("25", bounded);
    expect(above.isValid).toBe(false);
    expect(above.errorCode).toBe("between");

    expect(
      validateNumberAnswer("5", { ...defaultConfig, min: 10 }).errorCode,
    ).toBe("atLeast");
    expect(
      validateNumberAnswer("25", { ...defaultConfig, max: 20 }).errorCode,
    ).toBe("atMost");
  });

  it("allows negatives when min is unset or negative", () => {
    expect(
      validateNumberAnswer("-5", { ...defaultConfig, max: 10 }).answer,
    ).toBe("-5");
    expect(
      validateNumberAnswer("-5", { ...defaultConfig, min: -10 }).answer,
    ).toBe("-5");
    expect(
      validateNumberAnswer("-5", { ...defaultConfig, min: 0 }).errorCode,
    ).toBe("atLeast");
  });

  it("accepts off-step values within range", () => {
    expect(
      validateNumberAnswer("3", {
        ...defaultConfig,
        min: 0,
        max: 100,
        step: 5,
      }),
    ).toEqual({ isValid: true, answer: "3", errorCode: null });
  });
});

describe("typing and paste normalization helpers", () => {
  it("normalizes unicode and decimal commas while typing", () => {
    expect(normalizeNumberTyping("−１２", { allowDecimals: false })).toBe(
      "-12",
    );
    expect(normalizeNumberTyping("1,5", { allowDecimals: true })).toBe("1.5");
    expect(normalizeNumberTyping("1,5", { allowDecimals: false })).toBe("1,5");
    expect(normalizeNumberTyping("-", { allowDecimals: true })).toBe("-");
  });

  it("parses intermediate drafts for controls", () => {
    expect(parseNumberDraft("-", { allowDecimals: true })).toBeNull();
    expect(parseNumberDraft("", { allowDecimals: true })).toBeNull();
    expect(parseNumberDraft("12.", { allowDecimals: true })).toBe(12);
    expect(parseNumberDraft("-0.", { allowDecimals: true })).toBe(-0);
    expect(parseNumberDraft(".5", { allowDecimals: true })).toBe(0.5);
    expect(parseNumberDraft("abc", { allowDecimals: true })).toBeNull();
  });

  it("only allows numeric drafts for the field configuration", () => {
    const integer = { allowDecimals: false, min: 0 };
    expect(isAllowedNumberDraft("", integer)).toBe(true);
    expect(isAllowedNumberDraft("25", integer)).toBe(true);
    expect(isAllowedNumberDraft("٢٥", integer)).toBe(true);
    expect(isAllowedNumberDraft("-5", integer)).toBe(false);
    expect(isAllowedNumberDraft("12.5", integer)).toBe(false);
    expect(isAllowedNumberDraft("12a", integer)).toBe(false);
    expect(isAllowedNumberDraft("fsdfs", integer)).toBe(false);

    const decimal = { allowDecimals: true, min: -10 };
    expect(isAllowedNumberDraft("-", decimal)).toBe(true);
    expect(isAllowedNumberDraft("12.", decimal)).toBe(true);
    expect(isAllowedNumberDraft("-0.", decimal)).toBe(true);
    expect(isAllowedNumberDraft(".5", decimal)).toBe(true);
    expect(isAllowedNumberDraft("1,5", decimal)).toBe(true);
    expect(isAllowedNumberDraft("−5", decimal)).toBe(true);
    expect(isAllowedNumberDraft("1.2.3", decimal)).toBe(false);
    expect(isAllowedNumberDraft("1--2", decimal)).toBe(false);
    expect(isAllowedNumberDraft("abc", decimal)).toBe(false);
  });
});

describe("stepper and slider helpers", () => {
  it("adds decimal steps without floating point artefacts", () => {
    const config = {
      allowDecimals: true,
      showSlider: false,
      step: 0.1,
    };

    expect(stepNumberValue(0.2, 1, config)).toBe(0.3);
    expect(stepNumberValue(0.3, -1, config)).toBe(0.2);
    expect(stepNumberValue(0.1, 1, { ...config, step: 0.2 })).toBe(0.3);
    expect(formatNumberValue(stepNumberValue(0.2, 1, config), config)).toBe(
      "0.3",
    );
  });

  it("uses the documented start values from an empty input", () => {
    expect(getNumberStepStartValue(1, { min: 5 })).toBe(5);
    expect(getNumberStepStartValue(1, {})).toBe(0);
    expect(getNumberStepStartValue(1, { max: -5 })).toBe(-5);

    expect(getNumberStepStartValue(-1, { max: -5 })).toBe(-5);
    expect(getNumberStepStartValue(-1, { min: 5 })).toBe(5);
    expect(getNumberStepStartValue(-1, { min: -5, max: 10 })).toBe(0);

    expect(stepNumberValue(null, 1, { min: 5 })).toBe(5);
    expect(stepNumberValue(null, 1, {})).toBe(0);
    expect(stepNumberValue(null, 1, { max: -5 })).toBe(-5);
    expect(stepNumberValue(null, -1, { max: -5 })).toBe(-5);
    expect(stepNumberValue(null, -1, { min: 5 })).toBe(5);
  });

  it("clamps to bounds and disables at the bounds", () => {
    const config = { min: 0, max: 10 };
    expect(stepNumberValue(10, 1, config)).toBe(10);
    expect(stepNumberValue(0, -1, config)).toBe(0);
    expect(stepNumberValue(9, 1, config)).toBe(10);
    expect(stepNumberValue(100, -1, config)).toBe(10);

    expect(canDecreaseNumber(0, config)).toBe(false);
    expect(canIncreaseNumber(10, config)).toBe(false);
    expect(canDecreaseNumber(5, config)).toBe(true);
    expect(canIncreaseNumber(5, config)).toBe(true);
    expect(canDecreaseNumber(null, config)).toBe(true);
    expect(canIncreaseNumber(null, config)).toBe(true);
  });

  it("clamps the slider thumb and rests at min for empty or invalid input", () => {
    const config = { min: 10, max: 20 };
    expect(getNumberSliderValue(null, config)).toBe(10);
    expect(getNumberSliderValue(Number.NaN, config)).toBe(10);
    expect(getNumberSliderValue(5, config)).toBe(10);
    expect(getNumberSliderValue(15, config)).toBe(15);
    expect(getNumberSliderValue(25, config)).toBe(20);
  });

  it("toggles the sign and builds a valid preview sample", () => {
    expect(toggleNumberSignText("")).toBe("-");
    expect(toggleNumberSignText("25")).toBe("-25");
    expect(toggleNumberSignText("-25")).toBe("25");

    expect(getNumberSampleAnswer({})).toBe("25");
    expect(getNumberSampleAnswer({ min: 5 })).toBe("5");
    expect(getNumberSampleAnswer({ max: -5 })).toBe("-5");
    expect(
      getNumberSampleAnswer({
        min: 1,
        max: 10,
        step: 1,
        allowDecimals: false,
      }),
    ).toBe("5");
  });

  it("formats affixes without showing them in the canonical answer", () => {
    expect(
      formatNumberWithAffixes(1250, { prefix: "₹" }, { locale: "en-US" }),
    ).toBe("₹1,250");
    expect(
      formatNumberWithAffixes(25, { suffix: "yrs" }, { locale: "en-US" }),
    ).toBe("25 yrs");
    expect(
      formatNumberWithAffixes("50", { suffix: "%" }, { group: false }),
    ).toBe("50%");
  });
});

describe("number translations", () => {
  const field: FormField = {
    id: "field_number",
    createdAt: new Date(),
    updatedAt: new Date(),
    formId: "form_1",
    fieldName: "Budget",
    fieldDescription: "Enter your budget",
    fieldConfiguration: {
      inputType: "number",
      inputConfiguration: {
        ...numberInputConfigSchema.parse({}),
        placeholder: "Enter amount",
        prefix: "₹",
        suffix: "yrs",
      },
    },
  };

  it("collects and resolves the number placeholder and affixes", () => {
    const form = {
      welcomeScreenTitle: "Welcome",
      welcomeScreenMessage: "Fill this in",
      welcomeScreenCTALabel: "Start",
      defaultLanguage: "en" as const,
      enabledLanguages: ["hi" as const],
    };

    const strings = collectTranslatableStrings(form, [field]);
    expect(strings).toContainEqual(
      expect.objectContaining({
        path: "fields.field_number.placeholder",
        text: "Enter amount",
      }),
    );
    expect(strings).toContainEqual(
      expect.objectContaining({
        path: "fields.field_number.prefix",
        text: "₹",
      }),
    );
    expect(strings).toContainEqual(
      expect.objectContaining({
        path: "fields.field_number.suffix",
        text: "yrs",
      }),
    );

    const resolved = resolveFieldText(form, "en", field);
    expect(resolved.placeholder).toBe("Enter amount");
    expect(resolved.prefix).toBe("₹");
    expect(resolved.suffix).toBe("yrs");

    const block = applyTranslationsPatch({
      form,
      fields: [field],
      language: "hi",
      patch: {
        "fields.field_number.placeholder": "राशि दर्ज करें",
        "fields.field_number.prefix": "रु.",
        "fields.field_number.suffix": "वर्ष",
      },
    });
    const translated = resolveFieldText(
      { ...form, translations: { hi: block } },
      "hi",
      field,
    );
    expect(translated.placeholder).toBe("राशि दर्ज करें");
    expect(translated.prefix).toBe("रु.");
    expect(translated.suffix).toBe("वर्ष");
  });
});
