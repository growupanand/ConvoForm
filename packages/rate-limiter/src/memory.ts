import { RATE_LIMIT_CONFIGS } from "./config";
import type { RateLimitCategory } from "./types";

const MAX_TRACKED_KEYS = 50_000;
const UNIT_MS = { s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000 } as const;

const windows = new Map<string, { count: number; reset: number }>();

/**
 * Fixed-window limit kept in this process. It is weaker than Redis: each
 * server instance counts on its own, and a restart clears it.
 */
export function limitInMemory(
  category: RateLimitCategory,
  identifier: string,
  now = Date.now(),
): { success: boolean; reset: number } {
  const { requests, window } = RATE_LIMIT_CONFIGS[category];
  const key = `${category}:${identifier}`;
  const current = windows.get(key);

  if (!current || current.reset <= now) {
    makeRoom(now);
    const reset = now + parseWindow(window);
    windows.set(key, { count: 1, reset });
    return { success: true, reset };
  }

  current.count += 1;
  return { success: current.count <= requests, reset: current.reset };
}

function makeRoom(now: number) {
  if (windows.size < MAX_TRACKED_KEYS) {
    return;
  }

  for (const [key, { reset }] of windows) {
    if (reset <= now) windows.delete(key);
  }

  // Still full of live keys: drop the oldest so memory use stays bounded.
  for (const key of windows.keys()) {
    if (windows.size < MAX_TRACKED_KEYS) break;
    windows.delete(key);
  }
}

function parseWindow(window: string) {
  const unit = window.slice(-1) as keyof typeof UNIT_MS;
  return Number.parseInt(window, 10) * UNIT_MS[unit];
}
