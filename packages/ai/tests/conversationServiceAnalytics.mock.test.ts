import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";
import type {
  ConversationEventName,
  ConversationEventProperties,
} from "@convoform/analytics";
import type { CoreConversation } from "@convoform/db/src/schema";
import { APICallError, RetryError } from "ai";
import { getModelInfo } from "../src/config";
import { ConversationManager } from "../src/managers/conversationManager";
import {
  ConversationService,
  type ConversationServiceDeps,
} from "../src/services/conversationService";
import { classifyAIError } from "../src/utils/classifyAIError";

const NAME_FIELD_ID = "field_name";
const AGE_FIELD_ID = "field_age";
const SECRET_ANSWER = "Priya Secret";

type TrackedEvent = [ConversationEventName, ConversationEventProperties];

function createConversation(
  overrides: Partial<CoreConversation> = {},
): CoreConversation {
  return {
    id: "conv_1",
    formId: "form_1",
    organizationId: "org_1",
    formOverview: "Overview",
    transcript: [{ role: "assistant", content: "What is your name?" }],
    formFieldResponses: [
      {
        id: NAME_FIELD_ID,
        fieldName: "Full name",
        fieldDescription: "Your full name",
        fieldConfiguration: { inputType: "text", inputConfiguration: {} },
        fieldValue: null,
      },
      {
        id: AGE_FIELD_ID,
        fieldName: "Age",
        fieldDescription: "Your age",
        fieldConfiguration: {
          inputType: "number",
          inputConfiguration: { min: 18 },
        },
        fieldValue: null,
      },
    ],
    finishedAt: null,
    isInProgress: true,
    metaData: {},
    currentFieldId: NAME_FIELD_ID,
    channelType: null,
    form: {
      id: "form_1",
      name: "Form",
      overview: "Overview",
      welcomeScreenTitle: "Welcome",
      welcomeScreenMessage: "Hello",
      welcomeScreenCTALabel: "Start",
      answerCheckProvider: "none",
      showCustomEndScreenMessage: false,
    },
    ...overrides,
  } as unknown as CoreConversation;
}

function createService(
  conversation: CoreConversation,
  deps: ConversationServiceDeps = {},
) {
  const events: TrackedEvent[] = [];
  const service = new ConversationService(
    new ConversationManager({ conversation }),
    "stream_1",
    undefined,
    {
      trackEvent: (name, properties) => events.push([name, properties]),
      ...deps,
    },
  );
  return { service, events };
}

async function readText(stream: AsyncIterable<unknown>) {
  let text = "";
  for await (const chunk of stream) {
    text += (chunk as { delta?: string }).delta ?? "";
  }
  return text;
}

const names = (events: TrackedEvent[]) => events.map(([name]) => name);
const find = (events: TrackedEvent[], name: ConversationEventName) =>
  events.find(([eventName]) => eventName === name)?.[1];

describe("ConversationService analytics", () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;
  const originalConsoleError = console.error;

  beforeEach(() => {
    process.env.E2E_MOCK_LLM = "1";
  });

  afterEach(() => {
    process.env.E2E_MOCK_LLM = originalEnv.E2E_MOCK_LLM ?? "";
    process.env.CONVERSATION_MODEL =
      originalEnv.CONVERSATION_MODEL ?? "groq:openai/gpt-oss-120b";
    process.env.AI_API_KEY = originalEnv.AI_API_KEY ?? "";
    globalThis.fetch = originalFetch;
    console.error = originalConsoleError;
  });

  function useProviderResponse(createResponse: () => Response) {
    process.env.E2E_MOCK_LLM = "";
    process.env.CONVERSATION_MODEL = "groq:openai/gpt-oss-120b";
    process.env.AI_API_KEY = "test-key";
    console.error = mock();
    globalThis.fetch = mock(async () =>
      createResponse(),
    ) as unknown as typeof fetch;
  }

  it("tracks the first field when the conversation starts", async () => {
    const { service, events } = createService(
      createConversation({ transcript: [] }),
    );

    await readText(await service.initialize());

    expect(events).toEqual([
      [
        "formField:reach",
        {
          fieldId: NAME_FIELD_ID,
          fieldType: "text",
          fieldIndex: 0,
          totalFields: 2,
        },
      ],
    ]);
  });

  it("tracks the answered field and then the next one, without the answer", async () => {
    const { service, events } = createService(createConversation());

    await readText(await service.process(SECRET_ANSWER, NAME_FIELD_ID));

    expect(names(events)).toEqual(["formField:answer", "formField:reach"]);
    expect(find(events, "formField:answer")).toEqual({
      fieldId: NAME_FIELD_ID,
      fieldType: "text",
      fieldIndex: 0,
      totalFields: 2,
      followUpNeeded: false,
      followUpCount: 0,
    });
    expect(find(events, "formField:reach")?.fieldId).toBe(AGE_FIELD_ID);
    // The mock model extracts "Ada Lovelace".
    expect(JSON.stringify(events)).not.toMatch(/Priya|Ada/);
  });

  it("counts rejected replies per field", async () => {
    const conversation = createConversation({ currentFieldId: AGE_FIELD_ID });
    const { service, events } = createService(conversation);

    await readText(await service.process("abc", AGE_FIELD_ID));
    await readText(await service.process("5", AGE_FIELD_ID));
    await readText(await service.process("30", AGE_FIELD_ID));
    await readText(await service.process(SECRET_ANSWER, NAME_FIELD_ID));

    const retries = events.filter(([name]) => name === "formField:retry");
    expect(retries.map(([, properties]) => properties)).toEqual([
      expect.objectContaining({ reason: "number_invalid", attempt: 1 }),
      expect.objectContaining({ reason: "number_invalid", attempt: 2 }),
    ]);

    const answers = events.filter(([name]) => name === "formField:answer");
    expect(answers.map(([, properties]) => properties)).toEqual([
      expect.objectContaining({
        fieldId: AGE_FIELD_ID,
        followUpNeeded: true,
        followUpCount: 2,
      }),
      expect.objectContaining({
        fieldId: NAME_FIELD_ID,
        followUpNeeded: false,
        followUpCount: 0,
      }),
    ]);
  });

  it("tracks the loop guard after the maximum number of follow-ups", async () => {
    const conversation = createConversation();
    conversation.form.answerCheckProvider = "cloudflare-clef";
    const { service, events } = createService(conversation, {
      checkAnswerSufficiency: async () => ({
        sufficient: false,
        confidence: 0.1,
        provider: "cloudflare-clef",
        model: "clef",
        latencyMs: 5,
      }),
    });

    for (const reply of ["ok", "hmm", "fine"]) {
      await readText(await service.process(reply, NAME_FIELD_ID));
    }

    expect(names(events)).toEqual([
      "formField:retry",
      "formField:retry",
      "formField:loopGuard",
      "formField:answer",
      "formField:reach",
    ]);
    expect(find(events, "formField:loopGuard")).toMatchObject({
      followUpCount: 2,
      maxFollowUps: 2,
    });
  });

  it("tracks an answer check that timed out", async () => {
    const conversation = createConversation();
    conversation.form.answerCheckProvider = "cloudflare-clef";
    const { service, events } = createService(conversation, {
      checkAnswerSufficiency: async () => ({
        sufficient: true,
        confidence: 0,
        provider: "cloudflare-clef",
        model: "clef",
        latencyMs: 1500,
        fallbackReason: "timeout",
      }),
    });

    await readText(await service.process(SECRET_ANSWER, NAME_FIELD_ID));

    expect(find(events, "ai:failed")).toMatchObject({
      operation: "checkAnswerSufficiency",
      errorType: "timeout",
      provider: "cloudflare-clef",
      latencyMs: 1500,
      usedFallback: true,
    });
  });

  it("tracks a failed extraction and still rejects the request", async () => {
    useProviderResponse(() =>
      Response.json(
        { error: { message: `bad prompt: ${SECRET_ANSWER}` } },
        { status: 401 },
      ),
    );
    const { service, events } = createService(createConversation());

    await expect(
      service.process(SECRET_ANSWER, NAME_FIELD_ID),
    ).rejects.toThrow();

    expect(names(events)).toEqual(["ai:failed"]);
    expect(find(events, "ai:failed")).toMatchObject({
      operation: "extractFieldAnswer",
      errorType: "auth_error",
      httpStatus: 401,
      ...getModelInfo(),
      usedFallback: false,
      fieldId: NAME_FIELD_ID,
    });
    expect(find(events, "ai:failed")?.latencyMs).toBeNumber();
    expect(JSON.stringify(events)).not.toContain(SECRET_ANSWER);
  });

  it("tracks a question the provider failed to stream", async () => {
    useProviderResponse(() =>
      Response.json({ error: { message: "bad" } }, { status: 400 }),
    );
    const { service, events } = createService(
      createConversation({ transcript: [] }),
    );

    // The respondent still gets the fallback question.
    expect(await readText(await service.initialize())).toContain("Full name");
    expect(find(events, "ai:failed")).toMatchObject({
      operation: "generateFieldQuestion",
      errorType: "invalid_request",
      httpStatus: 400,
      usedFallback: true,
    });
  });

  it("never breaks the conversation when tracking throws", async () => {
    const { service } = createService(createConversation(), {
      trackEvent: () => {
        throw new Error("PostHog unavailable");
      },
    });

    const text = await readText(
      await service.process(SECRET_ANSWER, NAME_FIELD_ID),
    );
    expect(text).not.toBe("");
  });
});

describe("classifyAIError", () => {
  const apiError = (statusCode?: number) =>
    new APICallError({
      message: "secret prompt",
      url: "https://example.com",
      requestBodyValues: {},
      statusCode,
    });

  it("returns the category of the last retried error", () => {
    expect(
      classifyAIError(
        new RetryError({
          message: "failed",
          reason: "maxRetriesExceeded",
          errors: [apiError(500), apiError(429)],
        }),
      ),
    ).toEqual({ errorType: "rate_limited", httpStatus: 429 });
  });

  it("recognises timeouts, server errors and unreachable providers", () => {
    expect(
      classifyAIError(new DOMException("timed out", "TimeoutError")),
    ).toEqual({ errorType: "timeout" });
    expect(classifyAIError(apiError(503))).toEqual({
      errorType: "provider_error",
      httpStatus: 503,
    });
    expect(classifyAIError(apiError())).toEqual({ errorType: "network_error" });
    expect(classifyAIError(new Error("x"))).toEqual({ errorType: "unknown" });
  });
});
