import { describe, expect, it } from "bun:test";
import type { CoreConversation } from "@convoform/db/src/schema";
import {
  type NumberInputConfigSchema,
  numberInputConfigSchema,
} from "@convoform/db/src/schema/formFields/number";
import { ConversationManager } from "../src/managers/conversationManager";
import { ConversationService } from "../src/services/conversationService";

const FIELD_ID = "field_number_1";

function createNumberConfig(
  overrides: Partial<NumberInputConfigSchema> = {},
): NumberInputConfigSchema {
  return {
    ...numberInputConfigSchema.parse({}),
    ...overrides,
  };
}

function createConversation(
  options: {
    config?: Partial<NumberInputConfigSchema>;
    channelType?: string | null;
    language?: string;
  } = {},
): CoreConversation {
  return {
    id: "conv_number_test",
    name: "Number test",
    transcript: [],
    formFieldResponses: [
      {
        id: FIELD_ID,
        fieldName: "Age",
        fieldDescription: "How old are you?",
        fieldConfiguration: {
          inputType: "number",
          inputConfiguration: createNumberConfig(options.config),
        },
        fieldValue: null,
      },
    ],
    formOverview: "Number form",
    formId: "form_number_test",
    organizationId: "org_number_test",
    finishedAt: null,
    isInProgress: true,
    metaData: options.language ? { language: options.language } : {},
    currentFieldId: FIELD_ID,
    createdAt: new Date(),
    updatedAt: new Date(),
    channelType: options.channelType ?? null,
    channelSenderId: null,
    form: {
      id: "form_number_test",
      name: "Number form",
      overview: "Number form",
      welcomeScreenTitle: "Welcome",
      welcomeScreenMessage: "Please answer the question",
      welcomeScreenCTALabel: "Start",
      isPublished: true,
      organizationId: "org_number_test",
      createdAt: new Date(),
      updatedAt: new Date(),
      publishedAt: null,
      showOrganizationName: false,
      showOrganizationLogo: false,
      showCustomEndScreenMessage: false,
      customEndScreenMessage: null,
      formFieldsOrders: [FIELD_ID],
      endScreenCTAUrl: null,
      endScreenCTALabel: null,
      answerCheckProvider: "none",
      defaultLanguage: "en",
      enabledLanguages: ["en", "hi"],
    },
    ...options,
  } as CoreConversation;
}

async function consumeTextDeltas(stream: AsyncIterable<unknown>) {
  let text = "";

  for await (const chunk of stream) {
    if (
      typeof chunk === "object" &&
      chunk !== null &&
      "type" in chunk &&
      (chunk as { type: string }).type === "text-delta" &&
      "delta" in chunk
    ) {
      text += (chunk as { delta: string }).delta;
    }
  }

  return text;
}

describe("ConversationService number answers", () => {
  it("accepts a numeric answer and saves the canonical string", async () => {
    const conversation = createConversation({
      config: { min: 0, max: 120 },
    });
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(manager, "stream_number_ok");

    const stream = await service.process("007", FIELD_ID);
    const text = await consumeTextDeltas(stream);

    const updated = manager.getConversation();
    expect(updated.formFieldResponses[0]?.fieldValue).toBe("7");
    expect(updated.finishedAt).not.toBeNull();
    expect(updated.isInProgress).toBe(false);
    expect(text).toContain("Form completed successfully!");
  });

  it("rejects non-numeric, decimal-when-off and out-of-range answers", async () => {
    const cases = [
      {
        answer: "abc",
        expected: "Enter a number, for example 25.",
      },
      {
        answer: "12.5",
        expected: "Enter a whole number.",
      },
      {
        answer: "150",
        expected: "Enter a number between 0 and 120",
      },
      {
        answer: "1e3",
        expected: "Enter a number, for example 25.",
      },
    ];

    for (const testCase of cases) {
      const conversation = createConversation({
        config: { min: 0, max: 120 },
      });
      const manager = new ConversationManager({ conversation });
      const service = new ConversationService(
        manager,
        `stream_number_bad_${testCase.answer}`,
      );

      const stream = await service.process(testCase.answer, FIELD_ID);
      const text = await consumeTextDeltas(stream);

      const updated = manager.getConversation();
      expect(updated.formFieldResponses[0]?.fieldValue).toBeNull();
      expect(updated.finishedAt).toBeNull();
      expect(updated.isInProgress).toBe(true);
      expect(text).toContain("Please try again.");
      expect(text).toContain(testCase.expected);
    }
  });

  it("reports min-only and max-only range errors", async () => {
    const minOnly = createConversation({ config: { min: 18 } });
    const minManager = new ConversationManager({ conversation: minOnly });
    const minService = new ConversationService(minManager, "stream_number_min");
    const minText = await consumeTextDeltas(
      await minService.process("12", FIELD_ID),
    );
    expect(minText).toContain("at least 18");
    expect(minManager.getConversation().formFieldResponses[0]?.fieldValue).toBe(
      null,
    );

    const maxOnly = createConversation({ config: { max: 10 } });
    const maxManager = new ConversationManager({ conversation: maxOnly });
    const maxService = new ConversationService(maxManager, "stream_number_max");
    const maxText = await consumeTextDeltas(
      await maxService.process("12", FIELD_ID),
    );
    expect(maxText).toContain("at most 10");
  });

  it("accepts decimals, negatives and commas when configured", async () => {
    const decimalConversation = createConversation({
      config: { min: -100, max: 100, allowDecimals: true },
    });
    const decimalManager = new ConversationManager({
      conversation: decimalConversation,
    });
    const decimalService = new ConversationService(
      decimalManager,
      "stream_number_decimal",
    );

    await consumeTextDeltas(await decimalService.process("−12,50", FIELD_ID));
    expect(
      decimalManager.getConversation().formFieldResponses[0]?.fieldValue,
    ).toBe("-12.5");
  });

  it("localizes the fixed reprompt in the respondent language", async () => {
    const conversation = createConversation({
      config: { min: 0, max: 120 },
      language: "hi",
    });
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(manager, "stream_number_hindi");

    const text = await consumeTextDeltas(
      await service.process("12.5", FIELD_ID),
    );

    expect(text).toContain("पूर्ण संख्या दर्ज करें।");
    expect(manager.getConversation().formFieldResponses[0]?.fieldValue).toBe(
      null,
    );
  });

  it("validates and canonicalizes freely typed channel answers", async () => {
    const validConversation = createConversation({
      config: { min: 0, max: 100000, prefix: "₹" },
      channelType: "telegram",
    });
    const validManager = new ConversationManager({
      conversation: validConversation,
    });
    const validService = new ConversationService(
      validManager,
      "stream_number_channel_ok",
    );

    await consumeTextDeltas(await validService.process("₹1,250", FIELD_ID));
    expect(
      validManager.getConversation().formFieldResponses[0]?.fieldValue,
    ).toBe("1250");

    const invalidConversation = createConversation({
      config: { min: 0, max: 100000, prefix: "₹" },
      channelType: "telegram",
    });
    const invalidManager = new ConversationManager({
      conversation: invalidConversation,
    });
    const invalidService = new ConversationService(
      invalidManager,
      "stream_number_channel_bad",
    );

    const invalidText = await consumeTextDeltas(
      await invalidService.process("₹12.5", FIELD_ID),
    );
    expect(invalidText).toContain("Enter a whole number.");
    expect(
      invalidManager.getConversation().formFieldResponses[0]?.fieldValue,
    ).toBeNull();
  });
});
