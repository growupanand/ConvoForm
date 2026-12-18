import { beforeEach, describe, expect, it } from "bun:test";
import {
  buildFieldQuestionPreviewKey,
  clearFieldQuestionPreviewCache,
  getCachedFieldQuestion,
  setCachedFieldQuestion,
} from "./fieldQuestionPreviewCache";

const baseInput = {
  fieldId: "field_1",
  language: "en",
  overview: "Collect feedback",
  tone: { preset: "default", customText: "" },
  fieldName: "Full name",
  fieldDescription: "Tell us your name",
  fieldConfiguration: {
    inputType: "text" as const,
    inputConfiguration: { placeholder: "Name" },
  },
  translations: {},
  position: 0,
};

describe("field question preview cache keys", () => {
  beforeEach(() => {
    clearFieldQuestionPreviewCache();
  });

  it("keeps the same key for unchanged content regardless of object key order", () => {
    const first = buildFieldQuestionPreviewKey(baseInput);
    const reordered = buildFieldQuestionPreviewKey({
      ...baseInput,
      fieldConfiguration: {
        inputConfiguration: { placeholder: "Name" },
        inputType: "text",
      },
    });

    expect(reordered).toBe(first);
    expect(first.startsWith("field_1:en:")).toBe(true);
  });

  it("changes the key when field content, overview, translations, language or position changes", () => {
    const base = buildFieldQuestionPreviewKey(baseInput);

    expect(
      buildFieldQuestionPreviewKey({ ...baseInput, fieldId: "field_2" }),
    ).not.toBe(base);
    expect(
      buildFieldQuestionPreviewKey({ ...baseInput, language: "hi" }),
    ).not.toBe(base);
    expect(
      buildFieldQuestionPreviewKey({ ...baseInput, overview: "Another" }),
    ).not.toBe(base);
    expect(
      buildFieldQuestionPreviewKey({
        ...baseInput,
        tone: { preset: "friendly", customText: "" },
      }),
    ).not.toBe(base);
    expect(
      buildFieldQuestionPreviewKey({ ...baseInput, fieldName: "Email" }),
    ).not.toBe(base);
    expect(
      buildFieldQuestionPreviewKey({
        ...baseInput,
        fieldDescription: "Another description",
      }),
    ).not.toBe(base);
    expect(
      buildFieldQuestionPreviewKey({
        ...baseInput,
        fieldConfiguration: {
          inputType: "text",
          inputConfiguration: { placeholder: "Other" },
        },
      }),
    ).not.toBe(base);
    expect(
      buildFieldQuestionPreviewKey({
        ...baseInput,
        translations: {
          hi: { fields: { field_1: { fieldName: "पूरा नाम" } } },
        },
      }),
    ).not.toBe(base);
    expect(
      buildFieldQuestionPreviewKey({ ...baseInput, position: 1 }),
    ).not.toBe(base);
  });

  it("stores and retrieves questions per key", () => {
    const key = buildFieldQuestionPreviewKey(baseInput);
    expect(getCachedFieldQuestion(key)).toBeUndefined();
    setCachedFieldQuestion(key, "What is your name?");
    expect(getCachedFieldQuestion(key)).toBe("What is your name?");
    clearFieldQuestionPreviewCache();
    expect(getCachedFieldQuestion(key)).toBeUndefined();
  });
});
