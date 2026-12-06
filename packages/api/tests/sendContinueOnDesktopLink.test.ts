import {
  afterAll,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";
import { enforceRateLimit } from "@convoform/rate-limiter";

import {
  continueOnDesktopDelivery,
  readPrimaryEmail,
  sendContinueOnDesktopLink,
} from "../src/actions/email/sendContinueOnDesktopLink";

const track = mock(() => Promise.resolve());
const limit = spyOn(enforceRateLimit, "DESKTOP_HANDOFF");
const send = spyOn(continueOnDesktopDelivery, "send");

const account = {
  email: "owner@example.com",
};

describe("readPrimaryEmail", () => {
  it("uses the account email", () => {
    expect(readPrimaryEmail(account)).toBe("owner@example.com");
  });

  it("trims the address", () => {
    expect(readPrimaryEmail({ email: "  owner@example.com  " })).toBe(
      "owner@example.com",
    );
  });

  it("returns nothing when the account has no address", () => {
    expect(readPrimaryEmail({ email: null })).toBeUndefined();
    expect(readPrimaryEmail({ email: "" })).toBeUndefined();
  });
});

describe("sendContinueOnDesktopLink", () => {
  beforeEach(() => {
    track.mockClear();
    limit.mockReset();
    send.mockReset();
    limit.mockResolvedValue(undefined);
    send.mockResolvedValue(undefined);
  });

  afterAll(() => {
    limit.mockRestore();
    send.mockRestore();
  });

  it("emails the signed-in account and records the handoff", async () => {
    const result = await sendContinueOnDesktopLink({
      userId: "user_1",
      orgId: "org_1",
      user: account,
      analytics: { track },
    });

    expect(result).toEqual({ email: "owner@example.com" });
    expect(limit).toHaveBeenCalledWith("user_1");
    expect(send).toHaveBeenCalledWith({ to: "owner@example.com" });
    expect(track).toHaveBeenCalledWith("mobileHandoff:emailSent", {
      distinctId: "user_1",
      properties: { userId: "user_1" },
      groups: { organization: "org_1" },
    });
  });

  it("does not email another address when the account has none", async () => {
    await expect(
      sendContinueOnDesktopLink({
        userId: "user_1",
        orgId: null,
        user: { email: null },
        analytics: { track },
      }),
    ).rejects.toThrow("Your account does not have an email address.");

    expect(limit).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalled();
  });

  it("does not send when the daily limit is already used", async () => {
    limit.mockRejectedValueOnce(new Error("limited"));

    await expect(
      sendContinueOnDesktopLink({
        userId: "user_1",
        orgId: "org_1",
        user: account,
        analytics: { track },
      }),
    ).rejects.toThrow("limited");

    expect(send).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalled();
  });
});
