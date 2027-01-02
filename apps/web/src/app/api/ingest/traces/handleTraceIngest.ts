import { isRateLimitError } from "@convoform/rate-limiter";
import type { createTraceIngestHandler } from "@convoform/tracing";
import { NextResponse } from "next/server";
import { z } from "zod/v4";

/** A page sends a few spans at a time, far below this. */
const MAX_BODY_BYTES = 64 * 1024;
const MAX_SPANS = 100;

const attributeSchema = z.object({
  key: z.string().max(100),
  value: z.object({ stringValue: z.string().max(1_000) }),
});

/** Only the fields our own browser tracer sends. Everything else is dropped. */
const tracePayloadSchema = z.object({
  resourceSpans: z
    .array(
      z.object({
        resource: z.object({ attributes: z.array(attributeSchema).max(10) }),
        scopeSpans: z
          .array(
            z.object({
              scope: z.object({ name: z.string().max(100) }),
              spans: z
                .array(
                  z.object({
                    traceId: z.string().regex(/^[0-9a-f]{32}$/),
                    spanId: z.string().regex(/^[0-9a-f]{16}$/),
                    parentSpanId: z
                      .string()
                      .regex(/^[0-9a-f]{16}$/)
                      .optional(),
                    name: z.string().max(200),
                    startTimeUnixNano: z.number(),
                    endTimeUnixNano: z.number(),
                    attributes: z.array(attributeSchema).max(50),
                    events: z
                      .array(
                        z.object({
                          name: z.string().max(200),
                          timeUnixNano: z.number(),
                          attributes: z.array(attributeSchema).max(20),
                        }),
                      )
                      .max(50),
                    status: z.object({
                      code: z.number(),
                      message: z.string().max(1_000).optional(),
                    }),
                  }),
                )
                .max(MAX_SPANS),
            }),
          )
          .max(1),
      }),
    )
    .max(1),
});

export type TraceIngestDeps = {
  /** True for a signed-in user or a respondent with a conversation. */
  isKnownVisitor: (headers: Headers) => Promise<boolean>;
  enforceRateLimit: (headers: Headers) => Promise<void>;
  forward: ReturnType<typeof createTraceIngestHandler>;
};

/** Forwards browser traces to Axiom for people who are using ConvoForm. */
export async function handleTraceIngest(
  request: Request,
  deps: TraceIngestDeps,
): Promise<Response> {
  try {
    await deps.enforceRateLimit(request.headers);
  } catch (error) {
    if (!isRateLimitError(error)) throw error;
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  if (!(await deps.isKnownVisitor(request.headers))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Too large" }, { status: 413 });
  }
  const rawBody = await request.text();
  if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Too large" }, { status: 413 });
  }

  const payload = tracePayloadSchema.safeParse(parseJson(rawBody));
  if (!payload.success) {
    return NextResponse.json({ error: "Invalid traces" }, { status: 400 });
  }

  const result = await deps.forward(payload.data);
  return NextResponse.json(result.data, { status: result.status });
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
