/**
 * Browser logger for the form viewer.
 *
 * Anything a client component imports is public, so this file must never read
 * a server token. Browser traces go to `/api/ingest/traces`, which adds the
 * Axiom token on the server.
 */

import { type ILogger, Logger } from "@convoform/logger";

/** Logs to the console in development. Returns nothing in production. */
export function createBrowserLogger(): ILogger | undefined {
  if (process.env.NODE_ENV === "production") {
    return undefined;
  }

  return new Logger({
    level: "debug",
    console: { enabled: true },
    env: process.env.NODE_ENV || "development",
  });
}
