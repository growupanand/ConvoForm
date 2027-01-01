/**
 * ============================================
 * ----------- CHANNELS SERVER ----------------
 * ============================================
 *
 * Next.js App Router wrapper for the ChannelServer.
 *
 * This is a thin bootstrap that:
 * 1. Creates a ChannelServer with InMemorySessionManager
 * 2. Exports GET and POST handlers
 *
 * All business logic lives in @convoform/channels.
 */

import {
  ChannelServer,
  DbSessionManager,
  buildChannelServerOperations,
  env,
} from "@convoform/channels";

// Node runtime: finishing a channel conversation now writes to Google Sheets,
// and googleapis uses Node built-ins that cannot be bundled for Edge.
export const runtime = "nodejs";
export const maxDuration = 60;

// ── Create Server ─────────────────────────────────────────

const sessionManager = new DbSessionManager();

const server = new ChannelServer({
  sessionManager,
  encryptionKey: env.ENCRYPTION_KEY,
  operations: buildChannelServerOperations(),
  controlSecret: env.INTERNAL_EMAIL_API_SECRET,
});

// ── Next.js Route Handlers ────────────────────────────────

export async function GET(req: Request) {
  return server.handleRequest(req);
}

export async function POST(req: Request) {
  return server.handleRequest(req);
}
