import { describe, expect, it, mock } from "bun:test";
import { RateLimitError } from "@convoform/rate-limiter";
import { createBrowserTracer } from "@convoform/tracing/edge";
import { type TraceIngestDeps, handleTraceIngest } from "./handleTraceIngest";

function createDeps(overrides: Partial<TraceIngestDeps> = {}) {
  return {
    isKnownVisitor: mock(async () => true),
    enforceRateLimit: mock(async () => undefined),
    forward: mock(async () => ({
      status: 200,
      data: { success: true as const },
    })),
    ...overrides,
  };
}

const post = (body: string) =>
  new Request("http://localhost/api/ingest/traces", { method: "POST", body });

/** The real body our browser tracer sends. */
async function createTraceBody() {
  const originalFetch = globalThis.fetch;
  let body = "";
  globalThis.fetch = mock(async (_url: unknown, init?: RequestInit) => {
    body = String(init?.body);
    return new Response();
  }) as never;

  try {
    const tracer = createBrowserTracer("convoform-react-client");
    tracer.setTraceId("conversation_1");
    const span = tracer.startSpan("submit_answer", { "conversation.id": "c" });
    span.addEvent("conversation_updated");
    span.end();
    await tracer.flush();
  } finally {
    globalThis.fetch = originalFetch;
  }
  return body;
}

describe("handleTraceIngest", () => {
  it("forwards what the browser tracer sends", async () => {
    const deps = createDeps();
    const body = await createTraceBody();

    expect((await handleTraceIngest(post(body), deps)).status).toBe(200);
    expect(deps.forward).toHaveBeenCalledWith(JSON.parse(body));
  });

  it("rejects strangers, floods, large and unknown bodies", async () => {
    const body = await createTraceBody();
    const cases: [number, string, Partial<TraceIngestDeps>][] = [
      [401, body, { isKnownVisitor: async () => false }],
      [
        429,
        body,
        {
          enforceRateLimit: async () => {
            throw new RateLimitError("slow down", 0);
          },
        },
      ],
      [413, "x".repeat(70_000), {}],
      [400, JSON.stringify({ anything: true }), {}],
      [400, "not json", {}],
    ];

    for (const [status, input, overrides] of cases) {
      const deps = createDeps(overrides);
      expect((await handleTraceIngest(post(input), deps)).status).toBe(status);
      expect(deps.forward).not.toHaveBeenCalled();
    }
  });
});
