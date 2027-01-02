import { describe, expect, it } from "bun:test";
import { getSecurityHeaders } from "./securityHeaders";

process.env.SKIP_ENV_VALIDATION = "1";

function getHeader(key: string, isDevelopment = false) {
  return getSecurityHeaders({
    isDevelopment,
    posthogHost: "https://us.i.posthog.com",
  }).find((header) => header.key === key)?.value;
}

describe("security headers", () => {
  it("does not let other websites frame the app", () => {
    expect(getHeader("X-Frame-Options")).toBe("DENY");
    expect(getHeader("Content-Security-Policy")).toContain(
      "frame-ancestors 'none'",
    );
  });

  it("limits scripts to known hosts", () => {
    const scripts = (isDevelopment: boolean) =>
      getHeader("Content-Security-Policy", isDevelopment)
        ?.split("; ")
        .find((directive) => directive.startsWith("script-src"))
        ?.split(" ");

    expect(scripts(false)).toContain("https://us-assets.i.posthog.com");
    expect(scripts(false)).not.toContain("'unsafe-eval'");
    expect(scripts(false)).not.toContain("https:");
    expect(scripts(true)).toContain("'unsafe-eval'");
  });

  it("is used for every route", async () => {
    const { default: nextConfig } = await import("../../next.config");
    const rules = (await nextConfig.headers?.()) ?? [];
    const allRoutes = rules.find((rule) => rule.source === "/:path*");

    expect(allRoutes?.headers.map((header) => header.key)).toContain(
      "Content-Security-Policy",
    );
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});
