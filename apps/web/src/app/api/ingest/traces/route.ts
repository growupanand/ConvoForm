import { createTraceIngestHandler } from "@convoform/tracing";
import { type NextRequest, NextResponse } from "next/server";

const handler = createTraceIngestHandler({
  axiomToken: process.env.AXIOM_TOKEN || process.env.AXIOM_OTLP_TOKEN,
  axiomDataset: process.env.AXIOM_DATASET,
});

export async function POST(req: NextRequest) {
  const body = await req.json();
  const result = await handler(body);
  return NextResponse.json(result.data, { status: result.status });
}
