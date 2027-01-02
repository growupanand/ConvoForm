import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { decrypt, encrypt } from "@convoform/common";
import { Schema } from "@convoform/db";
import { GoogleSheetsProvider } from "@convoform/integration";
import { and, eq, inArray, ne } from "drizzle-orm";
import { canDisconnectIntegration } from "../actions/integration/canDisconnectIntegration";
import { getOrganizationRole } from "../actions/organization/getOrganizationRole";
import { isOrganizationMember } from "../actions/organization/isOrganizationMember";
import { env } from "../env";
import { assertFormInOrg } from "../lib/formAccess";
import {
  consumeGoogleOAuthState,
  createGoogleOAuthState,
} from "../lib/googleOAuthState";
import { roleHasPermission } from "../lib/permissions";
import { describeErrorForLog } from "../lib/publicError";
import { formatFieldValueForExport } from "../lib/videoAnswer";
import { authProtectedProcedure } from "../procedures/authProtectedProcedure";
import { internalProcedure } from "../procedures/internalProcedure";
import { orgPermissionProcedure } from "../procedures/orgPermissionProcedure";
import { orgProtectedProcedure } from "../procedures/orgProtectedProcedure";
import { createTRPCRouter } from "../trpc";

const getGoogleCredentials = () => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error("Missing Google OAuth credentials");
  }

  return { clientId, clientSecret, redirectUri };
};

// Factory to get provider instance
// TODO: improvements to dependency injection or factory pattern
const getProvider = (providerName: string) => {
  switch (providerName) {
    case "google_sheets": {
      const { clientId, clientSecret, redirectUri } = getGoogleCredentials();
      return new GoogleSheetsProvider(clientId, clientSecret, redirectUri);
    }
    default:
      throw new Error(`Unknown provider: ${providerName}`);
  }
};

/** Settings saved before the token was dropped can still hold an expired one. */
function withoutPickerToken(config: Record<string, unknown> | null) {
  const { temporaryAccessToken: _expired, ...rest } = config ?? {};
  return rest;
}

function getSessionId(session: { id: string } | null) {
  if (!session) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Session not found" });
  }
  return session.id;
}

export const integrationRouter = createTRPCRouter({
  // 1. List available integrations and user's connection status
  list: authProtectedProcedure.query(async ({ ctx }) => {
    const userIntegrations = await ctx.db.query.integration.findMany({
      where: eq(Schema.integration.userId, ctx.userId),
    });

    const googleSheets = userIntegrations.find(
      (i) => i.provider === "google_sheets",
    );

    const available = [
      {
        id: "google_sheets",
        name: "Google Sheets",
        icon: "google-sheets", // For UI
        connected: googleSheets !== undefined,
        canDisconnect:
          googleSheets !== undefined &&
          (await canDisconnectIntegration(
            { integrationId: googleSheets.id, userId: ctx.userId },
            ctx,
          )),
      },
    ];

    return available;
  }),

  // 2. Connect (Start OAuth)
  connect: orgPermissionProcedure({ integration: ["manage"] })
    .input(z.object({ provider: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const provider = getProvider(input.provider);
      const state = await createGoogleOAuthState(
        {
          flow: "integration_google_sheets",
          sessionId: getSessionId(ctx.auth.session),
        },
        ctx,
      );
      return { url: provider.getAuthUrl(state) };
    }),

  // 3. Callback (Exchange code for tokens)
  callback: orgPermissionProcedure({ integration: ["manage"] })
    .input(
      z.object({
        provider: z.string(),
        code: z.string(),
        state: z.string().max(200),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const provider = getProvider(input.provider);

      // Without this, a link could attach someone else's Google account to the
      // signed-in person's connection.
      const isOwnFlow = await consumeGoogleOAuthState(
        {
          state: input.state,
          flow: "integration_google_sheets",
          sessionId: getSessionId(ctx.auth.session),
        },
        ctx,
      );
      if (!isOwnFlow) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "This Google connection link expired. Please try again.",
        });
      }

      const tokens = await provider.callback(input.code);

      // Encrypt tokens before storing
      const encryptionKey = env.ENCRYPTION_KEY;

      const encryptedAccessToken = await encrypt(
        tokens.accessToken,
        encryptionKey,
      );
      const encryptedRefreshToken = tokens.refreshToken
        ? await encrypt(tokens.refreshToken, encryptionKey)
        : undefined;

      // Upsert integration for user
      // Check if exists
      const existing = await ctx.db.query.integration.findFirst({
        where: and(
          eq(Schema.integration.userId, ctx.userId),
          eq(Schema.integration.provider, input.provider),
        ),
      });

      if (existing) {
        await ctx.db
          .update(Schema.integration)
          .set({
            encryptedAccessToken,
            encryptedRefreshToken:
              encryptedRefreshToken ?? existing.encryptedRefreshToken, // Keep old refresh token if not provided new one
            expiresAt: tokens.expiresAt,
            updatedAt: new Date(),
          })
          .where(eq(Schema.integration.id, existing.id));
      } else {
        await ctx.db.insert(Schema.integration).values({
          userId: ctx.userId,
          provider: input.provider,
          encryptedAccessToken,
          encryptedRefreshToken,
          expiresAt: tokens.expiresAt,
        });
      }

      return { success: true };
    }),

  // 4. List Integrations for a specific Form
  listForForm: orgProtectedProcedure
    .input(z.object({ formId: z.string() }))
    .query(async ({ ctx, input }) => {
      await assertFormInOrg(ctx, input.formId);

      const formIntegrations = await ctx.db.query.formIntegration.findMany({
        where: eq(Schema.formIntegration.formId, input.formId),
        with: {
          integration: { columns: { provider: true, userId: true } },
        },
      });

      // Never send provider tokens to the browser. `config` can also hold a
      // temporary access token from the Google picker.
      return await Promise.all(
        formIntegrations.map(async ({ id, enabled, config, integration }) => ({
          id,
          enabled,
          config: {
            spreadsheetId: config?.spreadsheetId as string | undefined,
          },
          integration: { provider: integration.provider },
          // False once the person who connected it left. `sync` skips it then,
          // so the settings page can say that responses stopped.
          isOwnerInOrganization: await isOrganizationMember(
            ctx.orgId,
            integration.userId,
            ctx,
          ),
        })),
      );
    }),

  // 5. Manage (Enable/Disable/Configure for a form)
  manage: orgPermissionProcedure({ integration: ["manage"] })
    .input(
      z.object({
        formId: z.string(),
        provider: z.string(),
        enabled: z.boolean(),
        config: z
          .object({
            spreadsheetId: z.string().max(200).optional(),
            /** From the Google Picker. Used once, never stored. */
            temporaryAccessToken: z.string().max(4_096).optional(),
          })
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertFormInOrg(ctx, input.formId);

      const { temporaryAccessToken, ...newConfig } = input.config ?? {};

      // First find the user's integration record
      const userIntegration = await ctx.db.query.integration.findFirst({
        where: and(
          eq(Schema.integration.userId, ctx.userId),
          eq(Schema.integration.provider, input.provider),
        ),
      });

      if (!userIntegration) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "You must connect to the provider first",
        });
      }

      if (temporaryAccessToken && newConfig.spreadsheetId) {
        try {
          await getProvider(input.provider).openPickedSpreadsheet(
            newConfig.spreadsheetId,
            temporaryAccessToken,
          );
        } catch (error) {
          // Responses use the saved connection, which usually has access.
          console.warn(
            "Could not open the picked spreadsheet:",
            describeErrorForLog(error),
          );
        }
      }

      // Check if form integration exists
      const existing = await ctx.db.query.formIntegration.findFirst({
        where: and(
          eq(Schema.formIntegration.formId, input.formId),
          eq(Schema.formIntegration.integrationId, userIntegration.id),
        ),
      });

      if (existing) {
        await ctx.db
          .update(Schema.formIntegration)
          .set({
            enabled: input.enabled,
            config: {
              ...withoutPickerToken(existing.config),
              ...newConfig,
            },
          })
          .where(eq(Schema.formIntegration.id, existing.id));
      } else {
        await ctx.db.insert(Schema.formIntegration).values({
          formId: input.formId,
          integrationId: userIntegration.id,
          enabled: input.enabled,
          config: newConfig,
        });
      }

      // The caller's connection takes over from people who can no longer manage
      // integrations here. Otherwise nobody could turn those links off.
      const otherLinks = await ctx.db.query.formIntegration.findMany({
        where: and(
          eq(Schema.formIntegration.formId, input.formId),
          ne(Schema.formIntegration.integrationId, userIntegration.id),
        ),
        with: { integration: { columns: { provider: true, userId: true } } },
      });
      const replacedIds: string[] = [];
      for (const link of otherLinks) {
        if (link.integration.provider !== input.provider) continue;

        const role = await getOrganizationRole(
          ctx.orgId,
          link.integration.userId,
          ctx,
        );
        if (!roleHasPermission(role, { integration: ["manage"] })) {
          replacedIds.push(link.id);
        }
      }
      if (replacedIds.length > 0) {
        await ctx.db
          .delete(Schema.formIntegration)
          .where(inArray(Schema.formIntegration.id, replacedIds));
      }

      return { success: true };
    }),

  // 6. Disconnect (Delete integration)
  disconnect: authProtectedProcedure
    .input(z.object({ provider: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const userIntegration = await ctx.db.query.integration.findFirst({
        where: and(
          eq(Schema.integration.userId, ctx.userId),
          eq(Schema.integration.provider, input.provider),
        ),
        columns: { id: true },
      });

      if (!userIntegration) {
        return { success: true };
      }

      if (
        !(await canDisconnectIntegration(
          { integrationId: userIntegration.id, userId: ctx.userId },
          ctx,
        ))
      ) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message:
            "This connection is used by a form, so only owners and admins can disconnect it",
        });
      }

      await ctx.db
        .delete(Schema.integration)
        .where(eq(Schema.integration.id, userIntegration.id));
      return { success: true };
    }),

  // 7. Sync (Internal use)
  sync: internalProcedure
    .input(
      z.object({
        responseId: z.string().min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const response = await ctx.db.query.conversation.findFirst({
        where: eq(Schema.conversation.id, input.responseId),
      });

      if (!response) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Conversation not found",
        });
      }

      if (!response.finishedAt) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Conversation is not finished",
        });
      }

      // Fetch enabled integrations for this form
      // We need to join with integration table to get tokens
      const formIntegrations = await ctx.db.query.formIntegration.findMany({
        where: and(
          eq(Schema.formIntegration.formId, response.formId),
          eq(Schema.formIntegration.enabled, true),
        ),
        with: {
          integration: true,
        },
      });

      if (!formIntegrations.length) return { success: true, count: 0 };

      const encryptionKey = env.ENCRYPTION_KEY;

      // Build the row from the conversation stored on our side, never from
      // data supplied by the caller.
      const responseData: Record<string, unknown> = {};
      for (const field of response.formFieldResponses) {
        responseData[field.fieldName] = formatFieldValueForExport(
          field.fieldValue,
          field.fieldConfiguration?.inputType,
        );
      }
      for (const [key, value] of Object.entries(response.metaData ?? {})) {
        if (
          key === "trackingParams" &&
          value &&
          typeof value === "object" &&
          !Array.isArray(value)
        ) {
          // Spread hidden field values into columns named after the parameter
          // so sheet headers such as `advisor_code` get the captured value.
          for (const [paramName, paramValue] of Object.entries(value)) {
            if (typeof paramValue === "string") {
              responseData[paramName] = paramValue;
            }
          }
          continue;
        }

        responseData[`meta_${key}`] = value;
      }
      responseData.id = response.id;
      responseData.createdAt = response.createdAt.toISOString();

      let processed = 0;

      // Fetch form details for context
      const form = await ctx.db.query.form.findFirst({
        where: eq(Schema.form.id, response.formId),
        columns: {
          id: true,
          name: true,
          organizationId: true,
        },
      });

      if (!form) return { success: false, error: "Form not found" };

      for (const fi of formIntegrations) {
        try {
          const integration = fi.integration;

          // The connection belongs to a person. Stop sending responses to it
          // once they are no longer in the form's organization.
          if (
            !(await isOrganizationMember(
              form.organizationId,
              integration.userId,
              ctx,
            ))
          ) {
            console.warn(
              `Skipped integration ${fi.id}: its owner is not in the form's organization`,
            );
            continue;
          }

          if (integration.provider === "google_sheets") {
            const accessToken = await decrypt(
              integration.encryptedAccessToken,
              encryptionKey,
            );
            const refreshToken = integration.encryptedRefreshToken
              ? await decrypt(integration.encryptedRefreshToken, encryptionKey)
              : undefined;

            const { clientId, clientSecret, redirectUri } =
              getGoogleCredentials();

            const provider = new GoogleSheetsProvider(
              clientId,
              clientSecret,
              redirectUri,
            );

            const newConfig = await provider.onResponse(
              responseData,
              fi.config as any,
              { accessToken, refreshToken },
              { formId: form.id, formName: form.name },
            );

            if (newConfig) {
              await ctx.db
                .update(Schema.formIntegration)
                .set({ config: newConfig })
                .where(eq(Schema.formIntegration.id, fi.id));
            }
            processed++;
          }
        } catch (error) {
          console.error(
            `Failed to process integration ${fi.integration.provider}`,
            error,
          );
        }
      }

      return { success: true, processed };
    }),
});
