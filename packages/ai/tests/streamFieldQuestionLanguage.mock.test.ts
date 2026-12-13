import { describe, expect, it } from "bun:test";
import type { FormFieldResponses } from "@convoform/db/src/schema";
import {
  buildGenerateFieldQuestionPrompt,
  getGenerateFieldQuestionSystemPrompt,
} from "../src/ai-actions/streamFieldQuestion";

const currentField: FormFieldResponses = {
  id: "field_1",
  fieldName: "Full name",
  fieldDescription: "Your full legal name",
  fieldValue: null,
  fieldConfiguration: {
    inputType: "text",
    inputConfiguration: {},
  },
};

const baseParams = {
  formOverview: "A contact form",
  transcript: [],
  formFieldResponses: [],
  currentField,
  isFirstQuestion: true,
};

describe("question language directive", () => {
  it("keeps the system prompt independent of language (cache guard)", () => {
    const system = getGenerateFieldQuestionSystemPrompt("A contact form");
    expect(system).not.toContain("RESPONSE LANGUAGE");
    expect(system).toBe(getGenerateFieldQuestionSystemPrompt("A contact form"));
  });

  it("adds nothing when the respondent uses the default language", () => {
    const withoutLanguage = buildGenerateFieldQuestionPrompt(baseParams);
    const sameLanguage = buildGenerateFieldQuestionPrompt({
      ...baseParams,
      language: "en",
      defaultLanguage: "en",
    });

    expect(sameLanguage).toBe(withoutLanguage);
    expect(sameLanguage).not.toContain("RESPONSE LANGUAGE");
  });

  it("adds the language directive only for another language", () => {
    const prompt = buildGenerateFieldQuestionPrompt({
      ...baseParams,
      language: "hi",
      defaultLanguage: "en",
    });

    expect(prompt).toContain("### RESPONSE LANGUAGE");
    expect(prompt).toContain("Hindi (hi)");
    expect(prompt).toContain("Devanagari");
    expect(prompt).toContain("accept all of them");
  });

  it("asks using the display field name the engine passes", () => {
    const prompt = buildGenerateFieldQuestionPrompt({
      ...baseParams,
      currentField: { ...currentField, fieldName: "पूरा नाम" },
      language: "hi",
      defaultLanguage: "en",
    });

    expect(prompt).toContain("Name: पूरा नाम");
  });
});
