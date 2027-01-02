import { auth } from "@convoform/api";
import { getClientIp } from "@convoform/api/src/lib/clientIp";
import { findVerifiedConversationToken } from "@convoform/api/src/lib/conversationToken";
import { enforceRateLimit } from "@convoform/rate-limiter";
import { createTraceIngestHandler } from "@convoform/tracing";
import type { NextRequest } from "next/server";
import { handleTraceIngest } from "./handleTraceIngest";

const forward = createTraceIngestHandler({
  axiomToken: process.env.AXIOM_TOKEN || process.env.AXIOM_OTLP_TOKEN,
  axiomDataset: process.env.AXIOM_DATASET,
});

export async function POST(request: NextRequest) {
  return handleTraceIngest(request, {
    forward,
    enforceRateLimit: (headers) =>
      enforceRateLimit.TRACE_INGEST(getClientIp({ headers })),
    isKnownVisitor: async (headers) =>
      (await findVerifiedConversationToken(headers)) !== null ||
      (await auth.api.getSession({ headers })) !== null,
  });
}
