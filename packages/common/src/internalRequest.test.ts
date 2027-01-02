import { describe, expect, it } from "bun:test";
import {
  deriveSecret,
  signInternalRequest,
  verifyInternalRequestSignature,
} from "./internalRequest";

const secret = "shared-secret";
const request = {
  method: "POST",
  url: "https://app.test/api/internal/a",
  body: '{"id":1}',
};

describe("internal request signature", () => {
  it("accepts the signed request, also on another host", async () => {
    const header = await signInternalRequest(request, secret);

    expect(await verifyInternalRequestSignature(request, header, secret)).toBe(
      true,
    );
    expect(
      await verifyInternalRequestSignature(
        { ...request, url: "http://web:3000/api/internal/a?x=1" },
        header,
        secret,
      ),
    ).toBe(true);
  });

  it("rejects another path, method, body or secret", async () => {
    const header = await signInternalRequest(request, secret);

    for (const change of [
      { url: "https://app.test/api/internal/b" },
      { method: "GET" },
      { body: '{"id":2}' },
    ]) {
      expect(
        await verifyInternalRequestSignature(
          { ...request, ...change },
          header,
          secret,
        ),
      ).toBe(false);
    }
    expect(await verifyInternalRequestSignature(request, header, "other")).toBe(
      false,
    );
  });

  it("rejects an old request and a changed time", async () => {
    const header = await signInternalRequest(request, secret, 1_000);
    const verifyAt = (value: string, now: number) =>
      verifyInternalRequestSignature(request, value, secret, now);

    expect(await verifyAt(header, 1_300)).toBe(true);
    expect(await verifyAt(header, 1_301)).toBe(false);
    expect(await verifyAt(header.replace("t=1000", "t=1200"), 1_301)).toBe(
      false,
    );
    expect(await verifyAt("not a signature", 1_000)).toBe(false);
  });
});

describe("deriveSecret", () => {
  it("gives every job its own secret", async () => {
    const secrets = await Promise.all([
      deriveSecret(secret, "channel-control"),
      deriveSecret(secret, "realtime-token"),
      deriveSecret("other", "realtime-token"),
    ]);

    expect(new Set([secret, ...secrets]).size).toBe(4);
    expect(() => deriveSecret("", "channel-control")).toThrow("empty");
  });
});
