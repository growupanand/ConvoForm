import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Glob } from "bun";

process.env.SKIP_ENV_VALIDATION = "1";
process.env.AXIOM_TOKEN = "xaat-server-only-test-token";

const { default: nextConfig } = await import("../../next.config");

describe("public environment variables", () => {
  it("does not inline a server token into the browser bundle", () => {
    expect(JSON.stringify(nextConfig.env ?? {})).not.toContain(
      "xaat-server-only-test-token",
    );
  });

  it("never reads a token or secret from a public variable", () => {
    const sourceRoot = join(import.meta.dir, "..");
    const offenders: string[] = [];

    for (const path of new Glob("**/*.{ts,tsx}").scanSync(sourceRoot)) {
      if (path.endsWith(".test.ts")) continue;
      const source = readFileSync(join(sourceRoot, path), "utf8");
      if (/NEXT_PUBLIC_\w*(TOKEN|SECRET|PASSWORD)/.test(source)) {
        offenders.push(path);
      }
    }

    expect(offenders).toEqual([]);
  });
});
