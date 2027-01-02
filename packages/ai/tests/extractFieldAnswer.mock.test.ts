import { describe, expect, it } from "bun:test";
import { inputTypeEnum } from "@convoform/db/src/schema";
import { MockLanguageModelV2 } from "ai/test";
import { extractFieldAnswer } from "../src/ai-actions/extractFieldAnswer";

describe("extractFieldAnswer with MockLanguageModelV2", () => {
  const mockField = {
    id: "field_123",
    fieldName: "Email",
    fieldDescription: "User email address",
    formId: "form_123",
    fieldConfiguration: {
      inputType: inputTypeEnum.enum.text, // "text"
      inputConfiguration: {},
    },
    createdAt: new Date(),
    updatedAt: new Date(),
    fieldValue: null,
  };

  const mockTranscript = [
    {
      role: "assistant" as const,
      content: "What is your email?",
      createdAt: new Date(),
    },
    {
      role: "user" as const,
      content: "my email is test@example.com",
      createdAt: new Date(),
    },
  ];

  it("should extract a valid answer", async () => {
    const model = new MockLanguageModelV2({
      doGenerate: async () => ({
        finishReason: "stop",
        usage: { inputTokens: 10, outputTokens: 20, totalTokens: 30 },
        content: [
          {
            type: "text",
            text: JSON.stringify({
              answer: "test@example.com",
              confidence: 0.95,
              reasoning: "User explicitly provided email",
              isValid: true,
            }),
          },
        ],
        warnings: [],
      }),
    });

    const result = await extractFieldAnswer({
      formOverview: "Contact Form",
      transcript: mockTranscript,
      currentField: mockField,
      model,
    });

    expect(result.object).toEqual({
      answer: "test@example.com",
      confidence: 0.95,
      reasoning: "User explicitly provided email",
      isValid: true,
    });
  });

  it("should handle null answer extraction", async () => {
    const model = new MockLanguageModelV2({
      doGenerate: async () => ({
        finishReason: "stop",
        usage: { inputTokens: 10, outputTokens: 20 },
        content: [
          {
            type: "text",
            text: JSON.stringify({
              answer: null,
              confidence: 0.2,
              reasoning: "No answer found",
              isValid: false,
            }),
          },
        ],
        warnings: [],
      }),
    });

    const result = await extractFieldAnswer({
      formOverview: "Contact Form",
      transcript: [],
      currentField: mockField,
      model,
    });

    expect(result.object.answer).toBeNull();
    expect(result.object.isValid).toBe(false);
  });

  it("overrides LLM validity when rating is out of range", async () => {
    const ratingField = {
      ...mockField,
      fieldName: "Experience rating",
      fieldDescription: "Rate your experience from 1 to 5",
      fieldConfiguration: {
        inputType: inputTypeEnum.enum.rating,
        inputConfiguration: { maxRating: 5 },
      },
    };

    const model = new MockLanguageModelV2({
      doGenerate: async () => ({
        finishReason: "stop",
        usage: { inputTokens: 10, outputTokens: 20, totalTokens: 30 },
        content: [
          {
            type: "text",
            text: JSON.stringify({
              answer: "6",
              confidence: 0.95,
              reasoning: "User gave rating 6",
              isValid: true,
            }),
          },
        ],
        warnings: [],
      }),
    });

    const result = await extractFieldAnswer({
      formOverview: "Feedback Form",
      transcript: [
        {
          role: "assistant" as const,
          content: "On a scale of 1 to 5, how would you rate your experience?",
          createdAt: new Date(),
        },
        {
          role: "user" as const,
          content: "6",
          createdAt: new Date(),
        },
      ],
      currentField: ratingField,
      model,
    });

    expect(result.object.isValid).toBe(false);
    expect(result.object.answer).toBe("6");
  });

  it("keeps the answer out of the trace", async () => {
    const answer = "private-answer@example.com";
    const model = new MockLanguageModelV2({
      doGenerate: async () => ({
        finishReason: "stop",
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        content: [
          {
            type: "text",
            text: JSON.stringify({
              answer,
              confidence: 0.9,
              reasoning: `They wrote ${answer}`,
              isValid: true,
            }),
          },
        ],
        warnings: [],
      }),
    });
    const attributes: unknown[] = [];
    const span = {
      setAttribute: (...args: unknown[]) => attributes.push(args),
      setAttributes: (value: unknown) => attributes.push(value),
      setStatus: () => undefined,
      end: () => undefined,
    };

    await extractFieldAnswer({
      formOverview: "Contact Form",
      transcript: mockTranscript,
      currentField: mockField,
      model,
      tracer: { startSpan: () => span } as never,
    });

    expect(attributes.length).toBeGreaterThan(0);
    expect(JSON.stringify(attributes)).not.toContain(answer);
  });
});
