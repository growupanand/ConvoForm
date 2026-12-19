import { describe, expect, it } from "bun:test";
import { createNumberFieldMessages, createTranslator } from "@convoform/common";
import {
  canDecreaseNumber,
  canIncreaseNumber,
  formatNumberValue,
  getNumberSliderValue,
  numberInputConfigSchema,
  parseNumberDraft,
  stepNumberValue,
  validateNumberAnswer,
} from "@convoform/db/src/schema";

const messages = createNumberFieldMessages(createTranslator("en"));

function messageFor(
  answer: string,
  config: Parameters<typeof validateNumberAnswer>[1],
) {
  const result = validateNumberAnswer(answer, config);
  if (result.isValid) return null;
  return messages.error(result.errorCode, { min: config.min, max: config.max });
}

describe("number input errors", () => {
  const integerConfig = numberInputConfigSchema.parse({
    min: 0,
    max: 100,
  });

  it("maps every validation code to the documented copy", () => {
    expect(messageFor("", integerConfig)).toBe("Please enter a number.");
    expect(messageFor("abc", integerConfig)).toBe(
      "Enter a number, for example 25.",
    );
    expect(messageFor("12.5", integerConfig)).toBe("Enter a whole number.");
    expect(messageFor("-1", integerConfig)).toBe(
      "Enter a number between 0 and 100",
    );
    expect(messageFor("101", integerConfig)).toBe(
      "Enter a number between 0 and 100",
    );
    expect(messageFor("-1", { ...integerConfig, max: undefined })).toBe(
      "at least 0",
    );
    expect(messageFor("101", { ...integerConfig, min: undefined })).toBe(
      "at most 100",
    );
  });

  it("skips empty optional values", () => {
    expect(
      validateNumberAnswer("", integerConfig, { required: false }),
    ).toEqual({ isValid: true, answer: "", errorCode: null });
  });
});

describe("number stepper behaviour", () => {
  const decimalConfig = numberInputConfigSchema.parse({
    min: 0,
    max: 1,
    step: 0.1,
    allowDecimals: true,
  });

  it("steps from empty using min, max and zero rules", () => {
    expect(stepNumberValue(null, 1, { min: 5 })).toBe(5);
    expect(stepNumberValue(null, 1, {})).toBe(0);
    expect(stepNumberValue(null, -1, { max: -5 })).toBe(-5);
    expect(stepNumberValue(null, -1, { min: 5 })).toBe(5);
  });

  it("keeps decimal arithmetic exact and clamps at bounds", () => {
    expect(parseNumberDraft("0.2", decimalConfig)).toBe(0.2);
    expect(stepNumberValue(0.2, 1, decimalConfig)).toBe(0.3);
    expect(formatNumberValue(0.3, decimalConfig)).toBe("0.3");

    expect(canDecreaseNumber(0, decimalConfig)).toBe(false);
    expect(canIncreaseNumber(1, decimalConfig)).toBe(false);
    expect(stepNumberValue(1, 1, decimalConfig)).toBe(1);
    expect(canDecreaseNumber(0.5, decimalConfig)).toBe(true);
  });
});

describe("number slider sync", () => {
  const config = numberInputConfigSchema.parse({
    min: 10,
    max: 90,
    step: 5,
    showSlider: true,
  });

  it("rests at min for empty or invalid input without filling it", () => {
    expect(parseNumberDraft("", config)).toBeNull();
    expect(parseNumberDraft("-", config)).toBeNull();
    expect(getNumberSliderValue(parseNumberDraft("", config), config)).toBe(10);
    expect(getNumberSliderValue(parseNumberDraft("abc", config), config)).toBe(
      10,
    );
  });

  it("stays in sync with typed values and clamps out-of-range thumbs", () => {
    const typed = parseNumberDraft("50", config);
    expect(getNumberSliderValue(typed, config)).toBe(50);

    const outOfRange = parseNumberDraft("120", config);
    expect(outOfRange).toBe(120);
    expect(getNumberSliderValue(outOfRange, config)).toBe(90);
    expect(validateNumberAnswer("120", config)).toMatchObject({
      isValid: false,
      errorCode: "between",
    });

    // Dragging the slider writes the canonical text back to the input.
    expect(formatNumberValue(45, config)).toBe("45");
    expect(formatNumberValue(0.3, { step: 0.1 })).toBe("0.3");
  });
});
