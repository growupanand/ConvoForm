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

  it("tells the model to keep hidden field placeholders", () => {
    expect(
      getTranslateFormContentSystemPrompt({
        sourceLanguage: "en",
        targetLanguage: "hi",
      }),
    ).toContain("{{name}}");
  });

  describe("hidden field placeholders", () => {
    const check = (source: string, translated: string) =>
      findTranslationOutputProblem(
        [{ key: "title", text: source, context: "heading" }],
        [{ key: "title", text: translated }],
      );

    it("accepts moved placeholders and a translated fallback", () => {
      expect(
        check("Hi {{name|there}}, from {{city}}", "{{city}} से {{name|दोस्त}}"),
      ).toBeNull();
    });

    it("rejects renamed, dropped and added placeholders", () => {
      const problem = "changed its {{name}} placeholders";

      expect(check("Welcome to {{city}}", "{{शहर}} में स्वागत है")).toContain(
        problem,
      );
      expect(check("Welcome to {{city}}", "स्वागत है")).toContain(problem);
      expect(check("Welcome", "{{city}} में स्वागत है")).toContain(problem);
      expect(check("Hi {{name|there}}", "नमस्ते {{name}}")).toContain(problem);
    });
  });
});
