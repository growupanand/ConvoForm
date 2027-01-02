import { afterEach, describe, expect, it } from "bun:test";
import { getClientIp } from "../src/lib/clientIp";

const getIp = (forwardedFor?: string) =>
  getClientIp({
    headers: new Headers(
      forwardedFor ? { "x-forwarded-for": forwardedFor } : {},
    ),
  });

afterEach(() => {
  Reflect.deleteProperty(process.env, "TRUSTED_PROXY_COUNT");
});

describe("getClientIp", () => {
  it("ignores addresses the caller added", () => {
    expect(getIp("198.51.100.7")).toBe("198.51.100.7");
    expect(getIp("1.1.1.1, 198.51.100.7")).toBe("198.51.100.7");
  });

  it("looks past the proxies it is told about", () => {
    process.env.TRUSTED_PROXY_COUNT = "2";

    expect(getIp("1.1.1.1, 198.51.100.7, 10.0.0.1")).toBe("198.51.100.7");
    expect(getIp("198.51.100.7")).toBe("198.51.100.7");
  });

  it("falls back to one shared value", () => {
    expect(getIp()).toBe("unknown");
  });
});
