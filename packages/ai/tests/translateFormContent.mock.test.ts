import { describe, expect, it } from "bun:test";
import {
  buildTranslateFormContentPrompt,
  findTranslationOutputProblem,
  getTranslateFormContentSystemPrompt,
} from "../src/ai-actions/translateFormContent";

const strings = [
  {
    key: "form.welcomeScreenTitle",
    text: "Welcome",
    context: "heading" as const,
    maxLength: 300,
  },
  {
    key: "fields.field_1.options.opt_1",
    text: "Yes",
    context: "option" as const,
    maxLength: 100,
  },
];

describe("translateFormContent", () => {
  it("asks for natural Devanagari Hindi and preserves placeholders", () => {
    const system = getTranslateFormContentSystemPrompt({
      sourceLanguage: "en",
      targetLanguage: "hi",
    });

    expect(system).toContain("Devanagari");
    expect(system).toContain("placeholders");
    expect(system).toContain("line breaks");

    const prompt = buildTranslateFormContentPrompt({ strings });
    expect(prompt).toContain("form.welcomeScreenTitle");
    expect(prompt).toContain("fields.field_1.options.opt_1");
  });

  it("accepts a complete translation set", () => {
    expect(
      findTranslationOutputProblem(strings, [
        { key: "form.welcomeScreenTitle", text: "स्वागत है" },
        { key: "fields.field_1.options.opt_1", text: "हाँ" },
      ]),
    ).toBeNull();
  });

  it("rejects missing, extra and duplicate keys", () => {
    expect(
      findTranslationOutputProblem(strings, [
        { key: "form.welcomeScreenTitle", text: "स्वागत है" },
      ]),
    ).toContain("Expected 2 translations");

    expect(
      findTranslationOutputProblem(strings, [
        { key: "form.welcomeScreenTitle", text: "स्वागत है" },
        { key: "unknown.key", text: "हाँ" },
      ]),
    ).toContain("Unknown translation key");

    expect(
      findTranslationOutputProblem(strings, [
        { key: "form.welcomeScreenTitle", text: "स्वागत है" },
        { key: "form.welcomeScreenTitle", text: "स्वागत है" },
      ]),
    ).toContain("Duplicate translation key");
  });

  it("rejects over-long option labels and empty strings", () => {
    expect(
      findTranslationOutputProblem(strings, [
        { key: "form.welcomeScreenTitle", text: "स्वागत है" },
        { key: "fields.field_1.options.opt_1", text: "x".repeat(101) },
      ]),
    ).toContain("exceeds 100 characters");

    expect(
      findTranslationOutputProblem(strings, [
        { key: "form.welcomeScreenTitle", text: "  " },
        { key: "fields.field_1.options.opt_1", text: "हाँ" },
      ]),
    ).toContain("Empty translation");
  });
});
