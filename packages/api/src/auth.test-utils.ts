import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";

import { authOptions } from "./authOptions";

if (process.env.NODE_ENV === "production") {
  throw new Error(
    "The Better Auth test instance must not be loaded in production.",
  );
}

/**
 * Test-only Better Auth instance.
 *
 * Reuses the production auth options and appends the test utils plugin, which
 * exposes privileged helpers on `ctx.test`. Keep this module out of the web app
 * and channels server. Only local tests and tooling should import it.
 */
export const testAuth = betterAuth({
  ...authOptions,
  plugins: [...authOptions.plugins, testUtils()],
});
