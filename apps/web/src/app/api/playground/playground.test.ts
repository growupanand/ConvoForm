import { afterEach, beforeEach, describe, expect, it } from "bun:test";

const originalEnv = { ...process.env };
const originalFetch = globalThis.fetch;

// The model is created when the route loads, and needs a key for that.
process.env.AI_API_KEY ||= "fake-key";
const aiSdkRoute = await import("./ai-sdk/route");
const conversationRoute = await import("./conversation/route");

const handlers = [
  aiSdkRoute.GET,
  conversationRoute.GET,
  conversationRoute.POST,
] as ((request: never) => Promise<Response>)[];

let networkCalls = 0;

beforeEach(() => {
  networkCalls = 0;
  // Every AI call goes through fetch. A 401 is not retried.
  globalThis.fetch = (async () => {
    networkCalls += 1;
    return Response.json({ error: { message: "fake" } }, { status: 401 });
  }) as unknown as typeof fetch;
});

afterEach(() => {
  process.env = { ...originalEnv };
  globalThis.fetch = originalFetch;
});

describe("playground routes", () => {
  it("answer 404 in production and call no AI", async () => {
    process.env = { ...originalEnv, NODE_ENV: "production", E2E_MOCK_LLM: "" };

    for (const handler of handlers) {
      // Next.js turns this error into a 404 response.
      await expect(handler({} as never)).rejects.toMatchObject({
        digest: "NEXT_HTTP_ERROR_FALLBACK;404",
      });
    }
    expect(networkCalls).toBe(0);
  });

  it("still call the AI in development", async () => {
    process.env = {
      ...originalEnv,
      AI_API_KEY: "fake-key",
      NODE_ENV: "development",
      E2E_MOCK_LLM: "",
    };

    // The sample conversation can start only once, so skip its POST twin.
    for (const handler of handlers.slice(0, 2)) {
      networkCalls = 0;
      const response = await handler({} as never);
      expect(response.status).toBe(200);
      await response.text();
      expect(networkCalls).toBeGreaterThan(0);
    }
  });
});
