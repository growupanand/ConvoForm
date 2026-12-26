import { afterEach, describe, expect, it } from "bun:test";
import { generateText } from "ai";
import { getDefaultConfig, getProviderModel } from "../src/llm-providers";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("default OpenAI model", () => {
  it("turns reasoning off and omits temperature", async () => {
    let request: Record<string, unknown> = {};
    globalThis.fetch = (async (_input: unknown, init?: RequestInit) => {
      request = JSON.parse(String(init?.body));
      return new Response("{}", { status: 400 });
    }) as unknown as typeof fetch;

    const { provider, model } = getDefaultConfig();
    await generateText({
      model: getProviderModel(provider, model),
      prompt: "Hi",
      temperature: 0.3,
      maxRetries: 0,
    }).catch(() => undefined);

    expect(request.model).toBe("gpt-6-luna");
    expect(request.reasoning).toEqual({ effort: "none" });
    expect(request).not.toHaveProperty("temperature");
  });
});
