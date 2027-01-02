import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { and, db, eq } from "@convoform/db";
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
import {
  sendMagicLinkEmail,
  sendOrganizationInvitationEmail,
} from "@convoform/email";
import { APIError, type BetterAuthOptions } from "better-auth";
import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import {
  magicLink,
  oAuthProxy,
  organization as organizationPlugin,
} from "better-auth/plugins";

import { resolveActiveOrganizationForUser } from "@convoform/db/src/authMigration";

import { closeOrganizationForms } from "./actions/organization/closeOrganizationForms";
import { deleteOrganizationAiCredentials } from "./actions/organization/deleteOrganizationAiCredentials";
import { hasReachedOrganizationLimit } from "./actions/organization/hasReachedOrganizationLimit";
import { env } from "./env";
import { recordAuditLog } from "./lib/auditLog";
import { isAuditedAuthEndpoint, recordAuthAuditLog } from "./lib/authAuditLog";
import { accessControl, organizationRoles } from "./lib/permissions";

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

function handleUnsentAuthEmail(message: string, url: string) {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Email delivery is not configured. Set RESEND_API_KEY and EMAIL_FROM.",
    );
  }

  // Local development and e2e frequently use fake addresses. Keep the flow
  // usable by printing the link instead of failing sign-in.
  console.info(`${message} ${url}`);
}

/**
 * Shared Better Auth options.
 *
 * The web app builds its auth instance from these options. Test-only auth
 * instances can reuse them and append their own plugins, which keeps the
 * privileged test helpers out of the production auth config.
 */
export const authOptions = {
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
          handleUnsentAuthEmail(
            "[auth] Email is not configured. Open this magic link to sign in:",
            url,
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
      organizationLimit: (currentUser): Promise<boolean> =>
        hasReachedOrganizationLimit(currentUser.id, { db }),
      ac: accessControl,
      roles: organizationRoles,
      organizationHooks: {
        async beforeUpdateOrganization({ organization: updatedOrganization }) {
          if (typeof updatedOrganization.name === "string") {
            const name = updatedOrganization.name.trim();
            if (!name) {
              throw APIError.from("BAD_REQUEST", {
                code: "INVALID_ORGANIZATION_NAME",
                message: "Organization name cannot be empty",
              });
            }

            return {
              data: {
                ...updatedOrganization,
                name,
              },
            };
          }
        },
        async beforeDeleteOrganization({ organization: deletedOrganization }) {
          // Runs before the delete so a failure stops it. Otherwise forms would
          // stay open, and saved AI keys could outlive their organization.
          await closeOrganizationForms(deletedOrganization.id, { db });
          await deleteOrganizationAiCredentials(deletedOrganization.id, { db });
        },
        async afterRemoveMember({ member }) {
          // A removed member keeps a valid session, but it must not keep
          // pointing at the organization they no longer belong to. Clear the
          // active organization on every session for that user/organization.
          try {
            await db
              .update(session)
              .set({ activeOrganizationId: null })
              .where(
                and(
                  eq(session.userId, member.userId),
                  eq(session.activeOrganizationId, member.organizationId),
                ),
              );
          } catch (error) {
            console.warn(
              "[auth] Could not clear the removed member's active organization",
              error instanceof Error ? error.name : "UnknownError",
            );
          }
        },
      },
      async sendInvitationEmail({ id, email, role, organization, inviter }) {
        const inviteUrl = `${appUrl}/accept-invitation/${id}`;

        if (!emailConfigured) {
          handleUnsentAuthEmail(
            "[auth] Email is not configured. Open this organization invitation link:",
            inviteUrl,
          );
          return;
        }

        const inviterName =
          inviter.user.name?.trim() || inviter.user.email || "A teammate";

        try {
          await sendOrganizationInvitationEmail({
            to: email,
            organizationName: organization.name,
            inviterName,
            role,
            url: inviteUrl,
          });
        } catch (error) {
          if (process.env.NODE_ENV === "production") {
            throw error;
          }

          console.warn(
            `[auth] Could not send the organization invitation email. Open this link instead: ${inviteUrl}`,
          );
        }
      },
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
    enabled:
      process.env.NODE_ENV === "production" &&
      process.env.E2E_DISABLE_AUTH_RATE_LIMIT !== "1",
    storage: "database",
    modelName: "rateLimit",
    customRules: {
      "/sign-in/magic-link": { window: 60, max: 5 },
      "/magic-link/verify": { window: 60, max: 10 },
    },
  },
  hooks: {
    after: createAuthMiddleware(async (ctx) => {
      if (!isAuditedAuthEndpoint(ctx.path)) {
        return;
      }

      // The endpoint's own session is not passed on to this hook.
      const current = await getSessionFromCtx(ctx);
      await recordAuthAuditLog(
        {
          path: ctx.path,
          userId: current?.user.id ?? null,
          activeOrganizationId:
            (current?.session.activeOrganizationId as string | undefined) ??
            null,
          body: ctx.body,
          returned: ctx.context.returned,
        },
        { db },
      );
    }),
  },
  databaseHooks: {
    session: {
      create: {
        after: async (createdSession) => {
          await recordAuditLog(
            { action: "auth.signIn", userId: createdSession.userId },
            { db },
          );
        },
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
} satisfies BetterAuthOptions;
