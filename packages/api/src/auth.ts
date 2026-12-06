import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { db } from "@convoform/db";
import {
  account,
  invitation,
  organization,
  organizationMember,
  rateLimit,
  session,
  user,
  verification,
} from "@convoform/db/src/schema";
import { sendMagicLinkEmail } from "@convoform/email";
import { betterAuth } from "better-auth";
import {
  magicLink,
  oAuthProxy,
  organization as organizationPlugin,
} from "better-auth/plugins";

import { resolveActiveOrganizationForUser } from "@convoform/db/src/authMigration";

import { env } from "./env";

const previewUrl =
  env.VERCEL_ENV === "preview" && env.VERCEL_URL
    ? `https://${env.VERCEL_URL}`
    : undefined;

const appUrl = (
  previewUrl ??
  env.BETTER_AUTH_URL ??
  env.NEXT_PUBLIC_APP_URL ??
  (env.VERCEL_URL ? `https://${env.VERCEL_URL}` : "http://localhost:3000")
).replace(/\/+$/, "");

const productionUrl = (
  env.OAUTH_PROXY_PRODUCTION_URL ??
  env.BETTER_AUTH_URL ??
  env.NEXT_PUBLIC_APP_URL ??
  appUrl
).replace(/\/+$/, "");

const trustedOrigins = [
  appUrl,
  productionUrl,
  previewUrl,
  ...(process.env.NODE_ENV === "production" ? [] : ["http://localhost:3000"]),
  ...(env.BETTER_AUTH_TRUSTED_ORIGINS?.split(",") ?? []),
]
  .filter((origin): origin is string => Boolean(origin))
  .map((origin) => origin.trim())
  .filter(Boolean);

const uniqueTrustedOrigins = [...new Set(trustedOrigins)];

const baseURL =
  env.VERCEL_ENV === "preview"
    ? {
        allowedHosts: [
          ...new Set([
            ...uniqueTrustedOrigins.flatMap((origin) => {
              try {
                return [new URL(origin).hostname];
              } catch {
                return [];
              }
            }),
            "*.vercel.app",
          ]),
        ],
        fallback: productionUrl,
        protocol: "https" as const,
      }
    : appUrl;

if (env.OAUTH_PROXY_PRODUCTION_URL && !env.OAUTH_PROXY_SECRET) {
  console.warn(
    "[auth] OAUTH_PROXY_PRODUCTION_URL is set without OAUTH_PROXY_SECRET. Production, preview and local development must share the same OAUTH_PROXY_SECRET, or OAuth proxy sign-in will fail with a state mismatch.",
  );
}

if (
  env.VERCEL_ENV === "preview" &&
  (!env.OAUTH_PROXY_SECRET || !env.OAUTH_PROXY_PRODUCTION_URL)
) {
  console.warn(
    "[auth] Vercel preview OAuth proxy is not fully configured. Set OAUTH_PROXY_PRODUCTION_URL and a shared OAUTH_PROXY_SECRET on production, preview and local development.",
  );
}

const googleProvider =
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? {
        google: {
          clientId: env.GOOGLE_CLIENT_ID,
          clientSecret: env.GOOGLE_CLIENT_SECRET,
        },
      }
    : {};

const emailConfigured =
  Boolean(env.RESEND_API_KEY && env.EMAIL_FROM) &&
  process.env.E2E_MOCK_EMAIL !== "1";

export const auth = betterAuth({
  appName: "ConvoForm",
  baseURL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: uniqueTrustedOrigins,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user,
      session,
      account,
      verification,
      organization,
      member: organizationMember,
      invitation,
      rateLimit,
    },
  }),
  socialProviders: googleProvider,
  account: {
    encryptOAuthTokens: true,
  },
  plugins: [
    oAuthProxy({
      productionURL: productionUrl,
      secret: env.OAUTH_PROXY_SECRET ?? env.BETTER_AUTH_SECRET,
    }),
    magicLink({
      expiresIn: 300,
      sendMagicLink: async ({ email, url }) => {
        if (!emailConfigured) {
          // Self-hosting without an email provider (or the e2e suite): print
          // the one-time link so the operator can finish signing in. Do not
          // log the address.
          console.info(
            `[auth] Email is not configured. Open this magic link to sign in: ${url}`,
          );
          return;
        }

        try {
          await sendMagicLinkEmail({ to: email, url });
        } catch (error) {
          if (process.env.NODE_ENV === "production") {
            throw error;
          }

          // Local development and e2e frequently use fake addresses. Keep the
          // flow usable by printing the link instead of failing sign-in.
          console.warn(
            `[auth] Could not send the magic link email. Open this link to sign in: ${url}`,
          );
        }
      },
    }),
    organizationPlugin({
      allowUserToCreateOrganization: true,
      schema: {
        organization: {
          additionalFields: {
            isPersonal: {
              type: "boolean",
              required: false,
              defaultValue: false,
              input: false,
            },
          },
        },
      },
    }),
  ],
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    modelName: "rateLimit",
    customRules: {
      "/sign-in/magic-link": { window: 60, max: 5 },
      "/magic-link/verify": { window: 60, max: 10 },
    },
  },
  databaseHooks: {
    session: {
      create: {
        before: async (newSession) => {
          if (newSession.activeOrganizationId) {
            return { data: newSession };
          }

          const activeOrganizationId = await resolveActiveOrganizationForUser(
            newSession.userId,
          );

          return {
            data: {
              ...newSession,
              activeOrganizationId,
            },
          };
        },
      },
    },
    user: {
      create: {
        after: async (createdUser) => {
          try {
            const { analytics } = await import("@convoform/analytics");
            await analytics.track("user:create", {
              distinctId: createdUser.id,
              properties: {
                email: createdUser.email,
                name: createdUser.name,
              },
            });
          } catch (error) {
            console.warn(
              "Failed to track user creation",
              error instanceof Error ? error.name : "UnknownError",
            );
          }
        },
      },
    },
  },
});
