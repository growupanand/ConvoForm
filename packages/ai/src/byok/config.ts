/**
 * Limits for calls that run on an organization's own AI key. Every value has a
 * code default, so no `BYOK_*` variable has to be set.
 */

export const DEFAULT_BYOK_CHAT_TIMEOUT_MS = 10_000;
export const DEFAULT_BYOK_BACKGROUND_TIMEOUT_MS = 30_000;
export const DEFAULT_BYOK_FALLBACK_DAILY_LIMIT = 30;
export const DEFAULT_BYOK_FAILURE_LIMIT = 5;
export const DEFAULT_AI_DAILY_CONVERSATION_LIMIT = 20;

/**
 * Time for the second try on ConvoForm's key. The answer turn can hold one
 * answer check, one extraction and one question, and all of them must fit in
 * the route's 60 s limit.
 */
export const BYOK_FALLBACK_TIMEOUT_MS = {
  chat: 15_000,
  background: 25_000,
} as const;

export type ByokConfig = {
  /** Chat waits this long for the first token, or for a whole object. */
  chatTimeoutMs: number;
  backgroundTimeoutMs: number;
  /** Fallback calls on ConvoForm's key, per organization and UTC day. */
  fallbackDailyLimit: number;
  /** Failures in a row before a key is marked `failing`. */
  failureLimit: number;
};

export function getByokConfig(): ByokConfig {
  return {
    chatTimeoutMs: parseInteger(
      process.env.BYOK_CHAT_TIMEOUT_MS,
      DEFAULT_BYOK_CHAT_TIMEOUT_MS,
      { min: 1, max: 20_000 },
    ),
    backgroundTimeoutMs: parseInteger(
      process.env.BYOK_BACKGROUND_TIMEOUT_MS,
      DEFAULT_BYOK_BACKGROUND_TIMEOUT_MS,
      { min: 1, max: 55_000 },
    ),
    fallbackDailyLimit: parseInteger(
      process.env.BYOK_FALLBACK_DAILY_LIMIT,
      DEFAULT_BYOK_FALLBACK_DAILY_LIMIT,
      { min: 0, max: 100_000 },
    ),
    failureLimit: parseInteger(
      process.env.BYOK_FAILURE_LIMIT,
      DEFAULT_BYOK_FAILURE_LIMIT,
      { min: 1, max: 1_000 },
    ),
  };
}

/**
 * How many responses per UTC day an organization can start on ConvoForm's
 * shared key. -1 means no limit.
 */
export function getDailyConversationLimit(): number {
  return parseInteger(
    process.env.AI_DAILY_CONVERSATION_LIMIT,
    DEFAULT_AI_DAILY_CONVERSATION_LIMIT,
    { min: -1, max: 1_000_000 },
  );
}

function parseInteger(
  raw: string | undefined,
  fallback: number,
  { min, max }: { min: number; max: number },
): number {
  if (!raw?.trim()) {
    return fallback;
  }

  const value = Number(raw);
  return Number.isInteger(value) && value >= min && value <= max
    ? value
    : fallback;
}
