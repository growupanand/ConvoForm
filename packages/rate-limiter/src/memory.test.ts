import { afterEach, describe, expect, it } from "bun:test";

// biome-ignore lint/performance/noDelete: an empty string would not unset it
delete process.env.UPSTASH_REDIS_REST_URL;
// biome-ignore lint/performance/noDelete: an empty string would not unset it
delete process.env.UPSTASH_REDIS_REST_TOKEN;

const { enforceRateLimit, isRateLimitError } = await import("./index");
const { limitInMemory } = await import("./memory");
const { RateLimitCategory } = await import("./types");

const originalNodeEnv = process.env.NODE_ENV;
const setNodeEnv = (value: string | undefined) =>
  Object.assign(process.env, { NODE_ENV: value });

afterEach(() => {
  setNodeEnv(originalNodeEnv);
});

describe("rate limits without redis", () => {
  it("still applies in production", async () => {
    setNodeEnv("production");
    const answer = () => enforceRateLimit.CONVERSATION_ANSWER("conv_1");

    for (let index = 0; index < 30; index++) await answer();

    const error = await answer().catch((caught: unknown) => caught);
    expect(isRateLimitError(error)).toBe(true);
    await expect(
      enforceRateLimit.CONVERSATION_ANSWER("conv_2"),
    ).resolves.toBeUndefined();
  });

  it("stays off in development", async () => {
    setNodeEnv("development");
    for (let index = 0; index < 40; index++) {
      await enforceRateLimit.CONVERSATION_ANSWER("conv_dev");
    }
  });

  it("starts a new window after the old one ends", () => {
    const limit = (now: number) =>
      limitInMemory(RateLimitCategory.FILE_UPLOAD, "window", now).success;

    expect(limit(0)).toBe(true);
    expect(limit(9_999)).toBe(false);
    expect(limit(10_000)).toBe(true);
  });
});
