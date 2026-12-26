import { describe, expect, it } from "bun:test";

import { isMobileAllowedPath } from "./isMobileAllowedPath";

describe("isMobileAllowedPath", () => {
  it("allows sign-up, sign-in, workspace setup, invitations and AI providers", () => {
    expect(isMobileAllowedPath("/auth/register")).toBe(true);
    expect(isMobileAllowedPath("/auth/register/verify-email-address")).toBe(
      true,
    );
    expect(isMobileAllowedPath("/auth/sign-in")).toBe(true);
    expect(isMobileAllowedPath("/auth/sign-in/factor-one")).toBe(true);
    expect(isMobileAllowedPath("/organizations")).toBe(true);
    expect(isMobileAllowedPath("/accept-invitation/inv_123")).toBe(true);
    expect(isMobileAllowedPath("/settings/invitations")).toBe(true);
    expect(isMobileAllowedPath("/settings/ai-providers")).toBe(true);
  });

  it("keeps the editor and dashboard on the desktop gate", () => {
    expect(isMobileAllowedPath("/forms")).toBe(false);
    expect(isMobileAllowedPath("/forms/form_123")).toBe(false);
    expect(isMobileAllowedPath("/dashboard")).toBe(false);
    expect(isMobileAllowedPath("/settings/members")).toBe(false);
    expect(isMobileAllowedPath("/auth/register-extra")).toBe(false);
    expect(isMobileAllowedPath("/organizationsettings")).toBe(false);
  });
});
