import { describe, expect, it } from "bun:test";
import { testAiProviderConnection } from "../src/byok/testConnection";

const secret = "sk-test-fake-key-1234567890";
const accountId = "0123456789abcdef0123456789abcdef";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const structuredAnswer = JSON.stringify({
  answer: "Ada Lovelace",
  confidence: 1,
  reasoning: "The user stated their name.",
  isValid: true,
});

function openAiChatResponse(
  content: string | null = structuredAnswer,
  { finishReason = "stop", refusal = null as string | null } = {},
): Response {
  return jsonResponse({
    id: "chatcmpl-test",
    object: "chat.completion",
    created: 1,
    model: "gpt-6-luna",
    choices: [
      {
        index: 0,
        message: { role: "assistant", content, refusal },
        finish_reason: finishReason,
      },
    ],
    usage: { prompt_tokens: 5, completion_tokens: 1, total_tokens: 6 },
  });
}

function stubFetch(
  handler: (input: RequestInfo | URL, init?: RequestInit) => Response,
): typeof fetch {
  return handler as unknown as typeof fetch;
}

describe("testAiProviderConnection", () => {
  it("passes for an OpenAI key with a minimal real call", async () => {
    let requestedUrl = "";
    let authorization = "";
    let body = "";

    const result = await testAiProviderConnection({
      provider: "openai",
      secret,
      fetch: stubFetch(async (input, init) => {
        requestedUrl = input instanceof Request ? input.url : input.toString();
        authorization = new Headers(init?.headers).get("authorization") ?? "";
        body = String(init?.body ?? "");
        return openAiChatResponse();
      }),
    });

    expect(result).toEqual({
      ok: true,
      provider: "openai",
      model: "gpt-6-luna",
    });
    expect(requestedUrl).toContain("/chat/completions");
    expect(authorization).toBe(`Bearer ${secret}`);
    expect(body).not.toContain(secret);

    // Reasoning models reject `temperature` and `max_tokens`, and need room to
    // think before the answer.
    const request = JSON.parse(body);
    expect(request.response_format.type).toBe("json_schema");
    expect(request).not.toHaveProperty("temperature");
    expect(request).not.toHaveProperty("max_tokens");
    expect(request.max_completion_tokens).toBeGreaterThanOrEqual(1000);
  });

  it("turns reasoning off only for models that support it", async () => {
    const cases = [
      ["openai", undefined, "none"],
      ["openai", "gpt-6-sol", "none"],
      ["openai", "gpt-4o-mini", undefined],
      ["openai", "gpt-6-luna-pro", undefined],
      ["openrouter", undefined, "none"],
      ["openrouter", "meta-llama/llama-3.3-70b-instruct", undefined],
      ["groq", undefined, undefined],
    ] as const;

    for (const [provider, model, effort] of cases) {
      let request: Record<string, unknown> = {};
      const result = await testAiProviderConnection({
        provider,
        secret,
        model,
        fetch: stubFetch(async (_input, init) => {
          request = JSON.parse(String(init?.body));
          return openAiChatResponse();
        }),
      });

      expect(result.ok).toBe(true);
      expect(request.reasoning_effort).toBe(effort);
    }
  });

  it("does not blame structured output for a cut-off or refused answer", async () => {
    const responses = [
      () => openAiChatResponse('{"answer": "Ada', { finishReason: "length" }),
      () => openAiChatResponse("", { finishReason: "length" }),
      () => openAiChatResponse(null, { refusal: "I can't help with that." }),
      () => openAiChatResponse(null),
    ];

    for (const respond of responses) {
      let calls = 0;
      const result = await testAiProviderConnection({
        provider: "openai",
        secret,
        fetch: stubFetch(async () => {
          calls += 1;
          return respond();
        }),
      });

      expect(result).toMatchObject({
        ok: false,
        errorCode: "incomplete_response",
      });
      expect(JSON.stringify(result)).not.toContain("structured");
      expect(calls).toBe(1);
    }
  });

  it("keeps the original error for a 400 unrelated to structured output", async () => {
    const messages = [
      "Unsupported parameter: 'max_tokens' is not supported with this model.",
      "Invalid schema for response_format 'response'.",
      "Your account has insufficient credit.",
    ];

    for (const message of messages) {
      const result = await testAiProviderConnection({
        provider: "openai",
        secret,
        fetch: stubFetch(async (_input, init) =>
          JSON.parse(String(init?.body)).response_format
            ? jsonResponse({ error: { message } }, 400)
            : openAiChatResponse("OK"),
        ),
      });

      expect(result).toMatchObject({ ok: false, errorCode: "provider_error" });
      expect(JSON.stringify(result)).not.toContain(message);
    }
  });

  it("recognizes how providers say structured output is unsupported", async () => {
    const rejections = [
      [400, "This model does not support response format `json_schema`."],
      [
        400,
        "Invalid parameter: 'response_format' of type 'json_schema' is not supported with this model.",
      ],
      [422, "Unknown field: response_format"],
      [400, "JSON mode is not enabled for this model"],
    ] as const;

    for (const [status, message] of rejections) {
      const result = await testAiProviderConnection({
        provider: "custom",
        secret,
        baseUrl: "https://llm.example.com/v1",
        model: "my-model",
        fetch: stubFetch(async (_input, init) =>
          JSON.parse(String(init?.body)).response_format
            ? jsonResponse({ error: { message } }, status)
            : openAiChatResponse("OK"),
        ),
      });

      expect(result).toMatchObject({
        ok: false,
        errorCode: "structured_output_unsupported",
      });
    }
  });

  it("fails a model that ignores the requested structure", async () => {
    const result = await testAiProviderConnection({
      provider: "openai",
      secret,
      fetch: stubFetch(async () => openAiChatResponse("OK")),
    });

    expect(result).toMatchObject({
      ok: false,
      errorCode: "structured_output_unsupported",
    });
  });

  it("fails a model that rejects structured output but accepts text", async () => {
    const result = await testAiProviderConnection({
      provider: "groq",
      secret,
      model: "text-only-model",
      fetch: stubFetch(async (_input, init) =>
        JSON.parse(String(init?.body)).response_format
          ? jsonResponse({ error: { message: "json_schema unsupported" } }, 400)
          : openAiChatResponse("OK"),
      ),
    });

    expect(result).toMatchObject({
      ok: false,
      errorCode: "structured_output_unsupported",
    });
  });

  it("sends the schema to a custom provider", async () => {
    let responseFormat: { type?: string } = {};
    const result = await testAiProviderConnection({
      provider: "custom",
      secret,
      baseUrl: "https://llm.example.com/v1",
      model: "my-model",
      fetch: stubFetch(async (_input, init) => {
        responseFormat = JSON.parse(String(init?.body)).response_format;
        return openAiChatResponse();
      }),
    });

    expect(result).toMatchObject({ ok: true, model: "my-model" });
    expect(responseFormat.type).toBe("json_schema");
  });

  it("honours a model override", async () => {
    const result = await testAiProviderConnection({
      provider: "openai",
      secret,
      model: "gpt-6-sol",
      fetch: stubFetch(async () => openAiChatResponse()),
    });

    expect(result).toMatchObject({ ok: true, model: "gpt-6-sol" });
  });

  it("maps 401 to invalid_credentials without echoing the secret", async () => {
    const result = await testAiProviderConnection({
      provider: "openai",
      secret,
      fetch: stubFetch(async () =>
        jsonResponse({ error: { message: `bad key ${secret}` } }, 401),
      ),
    });

    expect(result).toMatchObject({
      ok: false,
      errorCode: "invalid_credentials",
    });
    expect(JSON.stringify(result)).not.toContain(secret);
  });

  it("maps 403, 404, 429 and 5xx responses", async () => {
    const cases = [
      [403, "forbidden"],
      [404, "not_found"],
      [429, "rate_limited"],
      [500, "provider_error"],
      [400, "provider_error"],
    ] as const;

    for (const [status, errorCode] of cases) {
      const result = await testAiProviderConnection({
        provider: "openai",
        secret,
        fetch: stubFetch(async () => jsonResponse({}, status)),
      });

      expect(result).toMatchObject({ ok: false, errorCode });
    }
  });

  it("maps network failures to network_error", async () => {
    const result = await testAiProviderConnection({
      provider: "openai",
      secret,
      fetch: stubFetch(() => {
        throw new TypeError("fetch failed");
      }),
    });

    expect(result).toMatchObject({ ok: false, errorCode: "network_error" });
  });

  it("times out without hanging", async () => {
    const result = await testAiProviderConnection({
      provider: "openai",
      secret,
      timeoutMs: 20,
      fetch: stubFetch(() => new Promise<Response>(() => undefined)),
    });

    expect(result).toMatchObject({ ok: false, errorCode: "timeout" });
  });

  it("rejects a custom provider without a base URL", async () => {
    let called = false;
    const result = await testAiProviderConnection({
      provider: "custom",
      secret,
      fetch: stubFetch(async () => {
        called = true;
        return openAiChatResponse();
      }),
    });

    expect(result).toMatchObject({
      ok: false,
      errorCode: "invalid_configuration",
    });
    expect(called).toBe(false);
  });

  it("requires a model for a custom provider", async () => {
    let called = false;
    const result = await testAiProviderConnection({
      provider: "custom",
      secret,
      baseUrl: "https://llm.example.com/v1",
      fetch: stubFetch(async () => {
        called = true;
        return openAiChatResponse();
      }),
    });

    expect(result).toMatchObject({
      ok: false,
      errorCode: "invalid_configuration",
      message: expect.stringContaining("Enter a model name"),
    });
    expect(called).toBe(false);
  });

  it("tests a custom provider against the supplied base URL", async () => {
    let requestedUrl = "";
    const result = await testAiProviderConnection({
      provider: "custom",
      secret,
      baseUrl: "https://llm.example.com/v1/",
      model: "my-model",
      fetch: stubFetch(async (input) => {
        requestedUrl = input instanceof Request ? input.url : input.toString();
        return openAiChatResponse();
      }),
    });

    expect(result).toMatchObject({ ok: true, provider: "custom" });
    expect(requestedUrl).toBe("https://llm.example.com/v1/chat/completions");
  });

  it("tests Cloudflare Clef with the account id and token", async () => {
    let requestedUrl = "";
    let authorization = "";

    const result = await testAiProviderConnection({
      provider: "cloudflare",
      secret,
      accountId,
      fetch: stubFetch(async (input, init) => {
        requestedUrl = input instanceof Request ? input.url : input.toString();
        authorization = new Headers(init?.headers).get("authorization") ?? "";
        return jsonResponse({ success: true, result: {} });
      }),
    });

    expect(result).toMatchObject({
      ok: true,
      provider: "cloudflare",
      model: "@cf/cloudflare/clef-flash",
    });
    expect(requestedUrl).toContain(`/accounts/${accountId}/ai/run/`);
    expect(requestedUrl).toContain("@cf/cloudflare/clef-flash");
    expect(authorization).toBe(`Bearer ${secret}`);
  });

  it("rejects Cloudflare without an account id", async () => {
    const result = await testAiProviderConnection({
      provider: "cloudflare",
      secret,
      fetch: stubFetch(async () => jsonResponse({ success: true })),
    });

    expect(result).toMatchObject({
      ok: false,
      errorCode: "invalid_configuration",
    });
  });

  it("maps a Cloudflare 401 to invalid_credentials", async () => {
    const result = await testAiProviderConnection({
      provider: "cloudflare",
      secret,
      accountId,
      fetch: stubFetch(async () => jsonResponse({ success: false }, 401)),
    });

    expect(result).toMatchObject({
      ok: false,
      errorCode: "invalid_credentials",
    });
  });
});
