import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";
import { inspect } from "node:util";
import {
  type LLMAnalyticsMetadata,
  type LanguageModel,
  analytics,
} from "@convoform/analytics";
import type {
  ConversationEventName,
  ConversationEventProperties,
} from "@convoform/analytics";
import type {
  AiProviderId,
  AiUseCase,
  CoreConversation,
} from "@convoform/db/src/schema";
import { generateObject } from "ai";
import { z } from "zod/v4";
import {
  type ByokHooks,
  ByokSecretError,
  type ByokSession,
  type StoredAiCredential,
  createByokSession,
} from "../src/byok/session";
import { runWithFallback } from "../src/byok/withFallback";
import { checkAnswerSufficiency } from "../src/decision";
import { generateConversationLabels } from "../src/labels";
import { CoreService } from "../src/services/coreService";

const ORG_KEY = "sk-fake-organization-key-1234567890";
const REPLY = "I am Priya";
const DEFAULT_KEY = "default-key";

/** Who paid for a call. Clef calls also name the Cloudflare account. */
const ORG = "organization";
const DEFAULT = "convoform";
const CLEF = "clef";

const extraction = JSON.stringify({
  answer: "Priya",
  confidence: 0.9,
  reasoning: "Given",
  isValid: true,
});

type Handler = (body: any, url: URL) => Response | Promise<Response>;

let calls: string[] = [];
let handlers: Record<string, Handler> = {};
let logged = "";

const originalEnv = { ...process.env };
const originalFetch = globalThis.fetch;
const originalConsole = { ...console };

beforeEach(() => {
  calls = [];
  handlers = { [DEFAULT]: answer, [ORG]: answer };
  logged = "";
  process.env.E2E_MOCK_LLM = "";
  process.env.AI_API_KEY = DEFAULT_KEY;
  process.env.CLOUDFLARE_AI_ACCOUNT_ID = "convoform";
  process.env.CLOUDFLARE_AI_API_TOKEN = "convoform-token";
  process.env.BYOK_CHAT_TIMEOUT_MS = "";
  process.env.BYOK_BACKGROUND_TIMEOUT_MS = "";

  for (const level of ["log", "info", "warn", "error", "debug"] as const) {
    console[level] = (...args: unknown[]) => {
      logged += inspect(args);
    };
  }

  globalThis.fetch = mock(async (input: string | URL | Request, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const account = url.pathname.match(/accounts\/([^/]+)/)?.[1];
    const usesOrgKey = JSON.stringify([
      ...new Headers(init?.headers).entries(),
    ]).includes(ORG_KEY);
    const payer = account ? CLEF : usesOrgKey ? ORG : DEFAULT;
    calls.push(account ? `${CLEF}/${account}` : payer);
    const handler = handlers[payer];
    if (!handler) throw new Error(`Unexpected request to ${url.host}`);

    const response = handler(JSON.parse(String(init?.body)), url);
    return init?.signal
      ? Promise.race([response, rejectOnAbort(init.signal)])
      : response;
  }) as unknown as typeof fetch;
});

afterEach(() => {
  process.env = { ...originalEnv };
  globalThis.fetch = originalFetch;
  Object.assign(console, originalConsole);
});

function rejectOnAbort(signal: AbortSignal) {
  return new Promise<never>((_, reject) => {
    signal.addEventListener("abort", () =>
      reject(new DOMException("Aborted", "AbortError")),
    );
  });
}

/** A chat completion: JSON for structured calls, text for questions. */
const answer: Handler = (body, url) => {
  // The local default can be an OpenAI model, which uses the Responses API.
  if (url.pathname.endsWith("/responses")) {
    return openAiResponse(body.stream ? undefined : extraction);
  }
  return body.stream
    ? sse([body.model === "org-model" ? "Own question?" : "Default question?"])
    : completion(extraction);
};

function openAiResponse(json?: string) {
  if (json !== undefined) {
    return Response.json({
      id: "1",
      created_at: 1,
      model: "m",
      output: [
        {
          type: "message",
          role: "assistant",
          id: "1",
          content: [{ type: "output_text", text: json, annotations: [] }],
        },
      ],
      usage: { input_tokens: 1, output_tokens: 1 },
    });
  }

  const events = [
    {
      type: "response.created",
      response: { id: "1", created_at: 1, model: "m" },
    },
    {
      type: "response.output_item.added",
      output_index: 0,
      item: { type: "message", id: "1" },
    },
    {
      type: "response.output_text.delta",
      item_id: "1",
      delta: "Default question?",
    },
    {
      type: "response.completed",
      response: { usage: { input_tokens: 1, output_tokens: 1 } },
    },
  ];
  return new Response(
    events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""),
    { headers: { "content-type": "text/event-stream" } },
  );
}

function completion(content: string) {
  return Response.json({
    id: "1",
    created: 1,
    model: "m",
    choices: [
      {
        index: 0,
        message: { role: "assistant", content },
        finish_reason: "stop",
      },
    ],
    usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
  });
}

function sse(texts: string[], ending = "stop") {
  const chunk = (choice: object) =>
    `data: ${JSON.stringify({
      id: "1",
      created: 1,
      model: "m",
      choices: [{ index: 0, ...choice }],
    })}\n\n`;
  const body = [
    ...texts.map((content) => chunk({ delta: { content } })),
    ending === "stop"
      ? chunk({ delta: {}, finish_reason: "stop" })
      : `data: ${JSON.stringify({ error: { message: ending } })}\n\n`,
    "data: [DONE]\n\n",
  ].join("");
  return new Response(body, {
    headers: { "content-type": "text/event-stream" },
  });
}

/** Providers can echo the key they reject. */
const rejectKey = () =>
  Response.json(
    { error: { message: `Incorrect API key provided: ${ORG_KEY}` } },
    { status: 401 },
  );

const hang = () => new Promise<Response>(() => undefined);

const clefChoice: Handler = (body) =>
  Response.json({
    answers: Object.fromEntries(
      Object.entries<any>(body.questions).map(([id, question]) => [
        id,
        question.type === "noul"
          ? { type: "noul", noul: 0.9 }
          : {
              type: "choice",
              choice: Object.keys(question.criteria)[0],
              confidence: 0.9,
            },
      ]),
    ),
  });

function createSession({
  useCases = ["chat", "decisions", "background"],
  provider = "openai",
  model = provider === "cloudflare" ? "@cf/cloudflare/clef-flash" : "org-model",
  consecutiveFailures = 0,
  isFallbackAllowed = true,
  decryptSecret = async () => ORG_KEY,
}: {
  useCases?: AiUseCase[];
  provider?: AiProviderId;
  model?: string;
  consecutiveFailures?: number;
  isFallbackAllowed?: boolean;
  decryptSecret?: ByokHooks["decryptSecret"];
} = {}) {
  const hooks = {
    decryptSecret: mock(decryptSecret),
    reserveFallback: mock(async () => isFallbackAllowed),
    recordFailure: mock(async () => undefined),
    resetFailures: mock(async () => undefined),
  } satisfies ByokHooks;
  const choose = (useCase: AiUseCase) =>
    useCases.includes(useCase)
      ? (["credential_1", model] as const)
      : ([null, null] as const);
  const [chatCredentialId, chatModel] = choose("chat");
  const [decisionsCredentialId, decisionsModel] = choose("decisions");
  const [backgroundCredentialId, backgroundModel] = choose("background");

  const byok = createByokSession(
    {
      organizationId: "org_1",
      credentials: [
        {
          id: "credential_1",
          organizationId: "org_1",
          provider,
          accountId: provider === "cloudflare" ? "org-account" : null,
          baseUrl: null,
          encryptedSecret: "ciphertext",
          iv: "iv",
          wrappedDataKey: "wrapped",
          keyVersion: 1,
          consecutiveFailures,
        } satisfies StoredAiCredential,
      ],
      settings: {
        chatCredentialId,
        chatModel,
        decisionsCredentialId,
        decisionsModel,
        backgroundCredentialId,
        backgroundModel,
      },
    },
    hooks,
  );

  return { byok, hooks };
}

function createConversation(): CoreConversation {
  const field = (id: string, fieldName: string) => ({
    id,
    fieldName,
    fieldDescription: `Your ${fieldName}`,
    fieldConfiguration: { inputType: "text", inputConfiguration: {} },
    fieldValue: null,
  });
  return {
    id: "conv_1",
    formId: "form_1",
    organizationId: "org_1",
    formOverview: "Overview",
    transcript: [{ role: "assistant", content: "What is your name?" }],
    formFieldResponses: [field("name", "Full name"), field("city", "City")],
    finishedAt: null,
    isInProgress: true,
    metaData: {},
    currentFieldId: "name",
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
  } as unknown as CoreConversation;
}

/** One respondent reply: extract the answer, then ask the next question. */
async function replyToForm(byok: ByokSession | null | undefined) {
  const events: Array<[ConversationEventName, ConversationEventProperties]> =
    [];
  const snapshots: string[] = [];
  const conversation = createConversation();
  const service = new CoreService({
    conversation,
    byok,
    trackEvent: (name, properties) => events.push([name, properties]),
    onUpdateConversation: async (updated) => {
      snapshots.push(JSON.stringify(updated));
    },
  });

  let question = "";
  for await (const chunk of await service.process(REPLY, "name")) {
    question += (chunk as { delta?: string }).delta ?? "";
  }

  return {
    question,
    savedAnswer: conversation.formFieldResponses[0]?.fieldValue,
    failures: events
      .filter(([name]) => name === "ai:failed")
      .map(([, properties]) => properties),
    everything: JSON.stringify(events) + snapshots.join("") + logged,
  };
}

describe("chat on the organization's own key", () => {
  it("uses only the own key and does no bookkeeping while it works", async () => {
    const { byok, hooks } = createSession();
    const result = await replyToForm(byok);

    expect(calls).toEqual([ORG, ORG]);
    expect(result.savedAnswer).toBe("Priya");
    expect(result.question).toBe("Own question?");
    expect(result.failures).toEqual([]);
    expect(hooks.reserveFallback).not.toHaveBeenCalled();
    expect(hooks.recordFailure).not.toHaveBeenCalled();
    expect(hooks.resetFailures).not.toHaveBeenCalled();
    expect(result.everything).not.toContain(ORG_KEY);
  });

  it("uses the default model without an own key", async () => {
    const { byok } = createSession({ useCases: [] });
    expect(byok).toBeNull();

    const result = await replyToForm(byok);
    expect(calls).toEqual([DEFAULT, DEFAULT]);
    expect(result.question).toBe("Default question?");
  });

  it("falls back after a rejected key and tries that key only once", async () => {
    handlers[ORG] = rejectKey;
    const { byok, hooks } = createSession();
    const result = await replyToForm(byok);

    // The failed key is not tried again for the next question.
    expect(calls).toEqual([ORG, DEFAULT, DEFAULT]);
    expect(byok?.hasUsedDefaultModel("chat")).toBe(true);
    expect(byok?.hasUsedDefaultModel("background")).toBe(false);
    expect(result.savedAnswer).toBe("Priya");
    expect(result.question).toBe("Default question?");
    expect(hooks.reserveFallback).toHaveBeenCalledTimes(2);
    expect(hooks.recordFailure).toHaveBeenCalledTimes(1);
    expect(hooks.recordFailure).toHaveBeenCalledWith(
      expect.objectContaining({ id: "credential_1" }),
      { code: "auth_error", countsTowardLimit: true },
    );
    expect(result.failures).toEqual([
      expect.objectContaining({
        operation: "extractFieldAnswer",
        provider: "openai",
        model: "org-model",
        modelSource: "byok",
        errorType: "auth_error",
        httpStatus: 401,
        usedFallback: true,
      }),
    ]);
  });

  it("never shows a key the provider echoed", async () => {
    handlers[ORG] = rejectKey;
    const { byok } = createSession({ isFallbackAllowed: false });
    const result = await replyToForm(byok);

    expect(result.everything).toContain("byok:call_failed");
    expect(result.everything).not.toContain(ORG_KEY);
    expect(result.everything).not.toContain("Incorrect API key");
  });

  it("traces the real model and only safe errors", async () => {
    handlers[ORG] = rejectKey;
    const traced: Array<LLMAnalyticsMetadata | undefined> = [];
    const errors: unknown[] = [];
    // PostHog tracing sits around the model and stores `JSON.stringify(error)`.
    const trace = spyOn(analytics, "createTracedModel").mockImplementation(
      (model, metadata) => {
        traced.push(metadata);
        return {
          ...(model as object),
          doGenerate: async (options: never) => {
            try {
              return await (model as Exclude<LanguageModel, string>).doGenerate(
                options,
              );
            } catch (error) {
              errors.push(error);
              throw error;
            }
          },
        } as LanguageModel;
      },
    );

    await replyToForm(createSession().byok);
    trace.mockRestore();

    expect(traced.map((metadata) => metadata?.modelSource)).toEqual([
      "byok",
      "default",
      "default",
    ]);
    expect(errors).toHaveLength(1);
    expect(JSON.stringify(errors) + inspect(errors)).not.toContain(ORG_KEY);
  });

  it("falls back when the own key is too slow", async () => {
    process.env.BYOK_CHAT_TIMEOUT_MS = "20";
    handlers[ORG] = hang;
    const { byok, hooks } = createSession();
    const result = await replyToForm(byok);

    expect(calls).toEqual([ORG, DEFAULT, DEFAULT]);
    expect(result.savedAnswer).toBe("Priya");
    expect(hooks.recordFailure).toHaveBeenCalledWith(expect.anything(), {
      code: "timeout",
      countsTowardLimit: true,
    });
  });

  it("keeps the reply as written when the fallback cap is used up", async () => {
    handlers[ORG] = rejectKey;
    const { byok } = createSession({ isFallbackAllowed: false });
    const result = await replyToForm(byok);

    expect(calls).toEqual([ORG]);
    expect(byok?.hasUsedDefaultModel("chat")).toBe(false);
    expect(result.savedAnswer).toBe(REPLY);
    // The plain question, written without AI.
    expect(result.question).toContain("City");
  });

  it("does not use ConvoForm's key when the cap cannot be checked", async () => {
    handlers[ORG] = rejectKey;
    const { byok, hooks } = createSession();
    hooks.reserveFallback.mockRejectedValue(new Error("db down"));
    const result = await replyToForm(byok);

    expect(calls).toEqual([ORG]);
    expect(result.savedAnswer).toBe(REPLY);
  });

  it("falls back when the saved key cannot be decrypted", async () => {
    for (const isKeyProblem of [true, false]) {
      calls = [];
      const { byok, hooks } = createSession({
        decryptSecret: async () => {
          throw new ByokSecretError(isKeyProblem);
        },
      });
      const result = await replyToForm(byok);

      expect(calls).toEqual([DEFAULT, DEFAULT]);
      expect(result.savedAnswer).toBe("Priya");
      // A missing master key is not the organization's fault.
      expect(hooks.recordFailure).toHaveBeenCalledWith(expect.anything(), {
        code: "decryption_failed",
        countsTowardLimit: isKeyProblem,
      });
    }
  });

  it("falls back for one question when the own model streams no text", async () => {
    handlers[ORG] = (body, url) => (body.stream ? sse([]) : answer(body, url));
    const { byok, hooks } = createSession();
    const result = await replyToForm(byok);

    expect(calls).toEqual([ORG, ORG, DEFAULT]);
    expect(result.question).toBe("Default question?");
    expect(hooks.recordFailure).toHaveBeenCalledWith(expect.anything(), {
      code: "empty_response",
      countsTowardLimit: true,
    });
  });

  it("never restarts a question that already started", async () => {
    handlers[ORG] = (body, url) =>
      body.stream ? sse(["Where do"], `broken ${ORG_KEY}`) : answer(body, url);
    const { byok } = createSession();
    const result = await replyToForm(byok);

    expect(calls).toEqual([ORG, ORG]);
    expect(result.question).toBe("Where do");
    expect(result.everything).not.toContain(ORG_KEY);
  });

  it("ends a series of failures with one write", async () => {
    const { byok, hooks } = createSession({ consecutiveFailures: 3 });
    await replyToForm(byok);
    expect(hooks.resetFailures).toHaveBeenCalledTimes(1);
  });

  it("does not send a temperature the connection test never tried", async () => {
    const bodies: any[] = [];
    handlers[ORG] = (body, url) => {
      bodies.push(body);
      return answer(body, url);
    };
    await replyToForm(createSession().byok);

    expect(bodies).toHaveLength(2);
    for (const body of bodies) {
      expect(body).not.toHaveProperty("temperature");
    }
  });

  it("ignores a key of another organization and a Clef key for chat", () => {
    const { byok } = createSession({ provider: "cloudflare" });
    expect(byok?.getTarget("chat")).toBeNull();
    expect(byok?.getTarget("decisions")).not.toBeNull();
  });
});

describe("background work on the organization's own key", () => {
  const run = (byok: ByokSession | null) =>
    runWithFallback({ useCase: "background", byok }, ({ model }, limits) =>
      generateObject({
        model,
        schema: z.object({ answer: z.string() }),
        prompt: "Summarize",
        ...limits,
      }),
    );

  it("uses the own key, and the default after a failure or a wrong shape", async () => {
    await run(createSession().byok);
    expect(calls).toEqual([ORG]);

    for (const handler of [rejectKey, () => completion('{"other":1}')]) {
      calls = [];
      handlers[ORG] = handler;
      const { object } = await run(createSession().byok);
      expect(object.answer).toBe("Priya");
      expect(calls).toEqual([ORG, DEFAULT]);
    }
  });

  it("falls back after a timeout and stops at the cap", async () => {
    process.env.BYOK_BACKGROUND_TIMEOUT_MS = "20";
    handlers[ORG] = hang;
    await run(createSession().byok);
    expect(calls).toEqual([ORG, DEFAULT]);

    calls = [];
    await expect(
      run(createSession({ isFallbackAllowed: false }).byok),
    ).rejects.toMatchObject({ name: "ByokFallbackUnavailableError" });
    expect(calls).toEqual([ORG]);
  });
});

describe("answer checks on the organization's own key", () => {
  const check = (
    byok: ByokSession | null,
    provider: "cloudflare-clef" | "llm" = "cloudflare-clef",
  ) =>
    checkAnswerSufficiency(
      {
        provider,
        fieldQuestion: "Your name?",
        fieldType: "text",
        answer: "Priya",
      },
      { byok },
    );

  beforeEach(() => {
    handlers[CLEF] = clefChoice;
    process.env.DECISION_TIMEOUT_MS = "";
  });

  it("uses the organization's Cloudflare account", async () => {
    const result = await check(createSession({ provider: "cloudflare" }).byok);
    expect(calls).toEqual([`${CLEF}/org-account`]);
    expect(result).toMatchObject({ sufficient: true, modelSource: "byok" });
  });

  it("asks the organization's LLM a yes/no question", async () => {
    handlers[ORG] = () => completion('{"sufficient":false,"confidence":0.9}');
    const result = await check(createSession().byok);
    expect(calls).toEqual([ORG]);
    expect(result).toMatchObject({
      sufficient: false,
      provider: "llm",
      model: "org-model",
    });
  });

  it("falls back to ConvoForm's Clef, which has no cap", async () => {
    handlers[ORG] = rejectKey;
    const { byok, hooks } = createSession({ isFallbackAllowed: false });
    const result = await check(byok, "llm");

    expect(calls).toEqual([ORG, `${CLEF}/convoform`]);
    expect(result).toMatchObject({ sufficient: true, modelSource: "default" });
    expect(result.fallbackReason).toBeUndefined();
    expect(hooks.reserveFallback).not.toHaveBeenCalled();
    expect(hooks.recordFailure).toHaveBeenCalledWith(expect.anything(), {
      code: "auth_error",
      countsTowardLimit: true,
    });
  });

  it("does not count a slow check as a broken key", async () => {
    process.env.DECISION_TIMEOUT_MS = "20";
    handlers[ORG] = hang;
    const { byok, hooks } = createSession();
    await check(byok);
    expect(hooks.recordFailure).toHaveBeenCalledWith(expect.anything(), {
      code: "timeout",
      countsTowardLimit: false,
    });
  });

  it("never runs the LLM check on the shared key for an own-key organization", async () => {
    await check(
      createSession({ useCases: ["chat", "background"] }).byok,
      "llm",
    );
    expect(calls).toEqual([`${CLEF}/convoform`]);

    calls = [];
    process.env.DECISION_LLM_MODEL = "groq:openai/gpt-oss-120b";
    handlers[DEFAULT] = () =>
      completion('{"sufficient":true,"confidence":0.9}');
    await check(null, "llm");
    expect(calls).toEqual([DEFAULT]);
  });
});

describe("labels on the organization's own key", () => {
  const label = (byok: ByokSession | null) =>
    generateConversationLabels(
      {
        transcript: [{ role: "user", content: "Hello" }],
        formFieldResponses: [],
      },
      { byok },
    );

  beforeEach(() => {
    handlers[CLEF] = clefChoice;
  });

  it("uses the organization's Cloudflare account", async () => {
    const labels = await label(createSession({ provider: "cloudflare" }).byok);
    expect(new Set(calls)).toEqual(new Set([`${CLEF}/org-account`]));
    expect(labels.temperature?.value).toBe("Hot");
  });

  it("lets the organization's LLM choose an allowed option", async () => {
    handlers[ORG] = (body) => {
      const { properties } = body.response_format.json_schema.schema;
      return completion(
        JSON.stringify({ value: properties.value.enum[1], confidence: 0.8 }),
      );
    };
    const labels = await label(createSession().byok);
    expect(new Set(calls)).toEqual(new Set([ORG]));
    expect(labels.temperature).toMatchObject({
      value: "Warm",
      score: 0.8,
      provider: "llm",
    });
  });

  it("falls back to Clef and counts all labels as one failure", async () => {
    handlers[ORG] = rejectKey;
    const { byok, hooks } = createSession();
    const labels = await label(byok);

    expect(labels.tone && labels.sentiment && labels.temperature).toBeTruthy();
    expect(hooks.recordFailure).toHaveBeenCalledTimes(1);
  });
});
