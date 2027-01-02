import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";

const limits = {
  CONVERSATION_START: mock(async () => undefined),
  CONVERSATION_START_PER_FORM: mock(async () => undefined),
};
mock.module("@convoform/rate-limiter", () => ({
  enforceRateLimit: limits,
  isRateLimitError: () => false,
}));
mock.module("@convoform/db/src/env", () => ({
  env: { DATABASE_URL: "postgresql://localhost/test" },
  databaseEnvSchema: {},
}));

const {
  MAX_TEXT_ANSWER_LENGTH,
  assertRespondentTurnAllowed,
  enforceConversationStartLimit,
} = await import("../src/actions/conversation/respondentTurnLimits");

function createTurn(
  inputType: string,
  answerLength: number,
  messageCount = 0,
): Parameters<typeof assertRespondentTurnAllowed>[0] {
  return {
    conversation: {
      transcript: Array.from({ length: messageCount }, () => ({
        role: "user",
        content: "hi",
      })),
      formFieldResponses: [
        { id: "field_1", fieldConfiguration: { inputType } },
      ],
    } as never,
    currentFieldId: "field_1",
    answerText: "a".repeat(answerLength),
  };
}

describe("assertRespondentTurnAllowed", () => {
  it("rejects a text answer above the limit but allows a full group", () => {
    const tooLong = MAX_TEXT_ANSWER_LENGTH + 1;

    expect(() =>
      assertRespondentTurnAllowed(createTurn("text", MAX_TEXT_ANSWER_LENGTH)),
    ).not.toThrow();
    expect(() =>
      assertRespondentTurnAllowed(createTurn("text", tooLong)),
    ).toThrow("too long");
    expect(() =>
      assertRespondentTurnAllowed(createTurn("repeatableGroup", tooLong)),
    ).not.toThrow();
  });

  it("stops a conversation that never ends", () => {
    expect(() =>
      assertRespondentTurnAllowed(createTurn("text", 1, 119)),
    ).not.toThrow();
    expect(() =>
      assertRespondentTurnAllowed(createTurn("text", 1, 120)),
    ).toThrow("message limit");
  });
});

describe("enforceConversationStartLimit", () => {
  const original = process.env.AI_DAILY_CONVERSATION_LIMIT;

  beforeEach(() => {
    process.env.AI_DAILY_CONVERSATION_LIMIT = "20";
    limits.CONVERSATION_START.mockClear();
    limits.CONVERSATION_START_PER_FORM.mockClear();
  });
  afterEach(() => {
    if (original === undefined) {
      Reflect.deleteProperty(process.env, "AI_DAILY_CONVERSATION_LIMIT");
    } else {
      process.env.AI_DAILY_CONVERSATION_LIMIT = original;
    }
  });

  it("limits one visitor on one form while the allowance is shared", async () => {
    const start = { visitor: "203.0.113.1", formId: "form_1" };
    await enforceConversationStartLimit({ ...start, usesSharedAi: true });

    expect(limits.CONVERSATION_START).toHaveBeenCalledWith("203.0.113.1");
    expect(limits.CONVERSATION_START_PER_FORM).toHaveBeenCalledWith(
      "form_1:203.0.113.1",
    );
  });

  it("has no per-form limit when there is no allowance to protect", async () => {
    for (const start of [
      { visitor: "203.0.113.1", formId: "form_1", usesSharedAi: false },
      { visitor: "unknown", formId: "form_1", usesSharedAi: true },
      { visitor: "203.0.113.1", formId: "demo", usesSharedAi: true },
    ]) {
      await enforceConversationStartLimit(start);
    }

    expect(limits.CONVERSATION_START).toHaveBeenCalledTimes(3);
    expect(limits.CONVERSATION_START_PER_FORM).not.toHaveBeenCalled();
  });
});
