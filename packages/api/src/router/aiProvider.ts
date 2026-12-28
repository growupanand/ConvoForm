import {
  getByokConfig,
  getByokProvider,
  supportsAiUseCase,
} from "@convoform/ai";
import {
  encryptAiCredentialSecret,
  getAiCredentialLast4,
} from "@convoform/common";
import { and, eq, gte, inArray, ne } from "@convoform/db";
import {
  type AiCredentialStatus,
  type AiProviderCredential,
  type AiUseCase,
  type OrganizationAiSettings,
  aiFallbackUsage,
  aiProviderCredential,
  aiProviderIdSchema,
  aiUseCaseSchema,
  organizationAiSettings,
  user,
} from "@convoform/db/src/schema";
import {
  forgetSensitiveValue,
  registerSensitiveValue,
} from "@convoform/logger";
import { enforceRateLimit } from "@convoform/rate-limiter";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import {
  type AiProviderAuditDb,
  recordAiProviderAudit,
} from "../lib/aiCredentials/audit";
import {
  getCurrentAiCredentialKeyVersion,
  getCurrentAiCredentialMasterKey,
} from "../lib/aiCredentials/masterKeys";
import { decryptCredentialSecret } from "../lib/aiCredentials/organizationAi";
import { assertSafeAiBaseUrl } from "../lib/aiCredentials/ssrf";
import {
  type AiProviderConnectionTestResult,
  testAiProviderConnection,
} from "../lib/aiCredentials/testProviderConnection";
import { orgPermissionProcedure } from "../procedures/orgPermissionProcedure";
import { orgProtectedProcedure } from "../procedures/orgProtectedProcedure";
import { createTRPCRouter } from "../trpc";
import type { ActionContext } from "../types/actionContextType";

const ACCOUNT_ID_PATTERN = /^[a-f0-9]{32}$/i;
const MIN_SECRET_LENGTH = 8;
const MAX_SECRET_LENGTH = 4_096;

const credentialIdInput = z.object({ id: z.string().min(1) });

const providerConnectionInput = {
  accountId: z.string().trim().min(1).max(128).optional(),
  baseUrl: z.string().trim().min(1).max(2_048).optional(),
  secret: z.string().trim().min(MIN_SECRET_LENGTH).max(MAX_SECRET_LENGTH),
};

const createInputSchema = z.object({
  provider: aiProviderIdSchema,
  label: z.string().trim().min(1).max(80),
  ...providerConnectionInput,
});

const replaceInputSchema = z.object({
  id: z.string().min(1),
  label: z.string().trim().min(1).max(80).optional(),
  ...providerConnectionInput,
});

const setUseCaseModelInputSchema = z.object({
  useCase: aiUseCaseSchema,
  credentialId: z.string().min(1).nullable(),
  model: z.string().trim().min(1).max(200).nullable(),
});

const setEnabledInputSchema = z.object({
  id: z.string().min(1),
  enabled: z.boolean(),
});

const testInputSchema = z
  .object({
    id: z.string().min(1).optional(),
    /** Tests a new secret for this saved credential, before it is replaced. */
    replaceId: z.string().min(1).optional(),
    provider: aiProviderIdSchema.optional(),
    secret: z
      .string()
      .trim()
      .min(MIN_SECRET_LENGTH)
      .max(MAX_SECRET_LENGTH)
      .optional(),
    accountId: providerConnectionInput.accountId,
    baseUrl: providerConnectionInput.baseUrl,
    model: z.string().trim().min(1).max(200).optional(),
  })
  .refine(
    (value) => {
      if (value.id) {
        return (
          !value.replaceId &&
          !value.provider &&
          !value.secret &&
          !value.accountId &&
          !value.baseUrl
        );
      }

      // The provider of a saved credential can't change.
      return Boolean(
        value.secret && (value.replaceId ? !value.provider : value.provider),
      );
    },
    {
      message:
        "Provide either a saved credential id (with an optional model) or a provider and secret",
    },
  );

type PublicAiProviderCredential = {
  id: string;
  provider: AiProviderCredential["provider"];
  label: string;
  baseUrl: string | null;
  last4: string;
  status: AiProviderCredential["status"];
  lastTestedAt: Date | null;
  lastTestResult: string | null;
  /** The last failed AI call: a safe category, never provider text. */
  lastFailureCode: string | null;
  lastFailureAt: Date | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
};

type PublicCredentialFields = Pick<
  AiProviderCredential,
  | "id"
  | "provider"
  | "label"
  | "baseUrl"
  | "last4"
  | "status"
  | "lastTestedAt"
  | "lastTestResult"
  | "lastFailureCode"
  | "lastFailureAt"
  | "createdBy"
  | "createdAt"
  | "updatedAt"
>;

type AiProviderDb = ActionContext["db"];
type AiProviderTx = Parameters<Parameters<AiProviderDb["transaction"]>[0]>[0];

type AiProviderDbLike = {
  insert: AiProviderDb["insert"];
  update: AiProviderDb["update"];
  delete: AiProviderDb["delete"];
  query: AiProviderDb["query"];
  transaction: AiProviderDb["transaction"];
};

type AiProviderRouterContext = {
  db: AiProviderDbLike;
  orgId: string;
};

type PublicAiSettings = Record<
  "chat" | "decisions" | "background",
  { credentialId: string | null; model: string | null }
>;

/**
 * Only the fields a client may see. Ciphertext, IVs, wrapped keys and the
 * secret itself are never part of this projection.
 */
function toPublicCredential(
  row: PublicCredentialFields,
): PublicAiProviderCredential {
  return {
    id: row.id,
    provider: row.provider,
    label: row.label,
    baseUrl: row.baseUrl,
    last4: row.last4,
    status: row.status,
    lastTestedAt: row.lastTestedAt,
    lastTestResult: row.lastTestResult,
    lastFailureCode: row.lastFailureCode,
    lastFailureAt: row.lastFailureAt,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toPublicSettings(
  row: OrganizationAiSettings | undefined,
): PublicAiSettings {
  return {
    chat: {
      credentialId: row?.chatCredentialId ?? null,
      model: row?.chatModel ?? null,
    },
    decisions: {
      credentialId: row?.decisionsCredentialId ?? null,
      model: row?.decisionsModel ?? null,
    },
    background: {
      credentialId: row?.backgroundCredentialId ?? null,
      model: row?.backgroundModel ?? null,
    },
  };
}

/** Fallback calls are counted per UTC day. */
function getYesterday(): string {
  return new Date(Date.now() - 24 * 60 * 60 * 1_000).toISOString().slice(0, 10);
}

function notFoundError() {
  return new TRPCError({
    code: "NOT_FOUND",
    message: "AI provider credential not found",
  });
}

function badRequestError(message: string) {
  return new TRPCError({ code: "BAD_REQUEST", message });
}

async function getCredentialForOrg(
  ctx: { db: AiProviderRouterContext["db"]; orgId: string },
  id: string,
): Promise<AiProviderCredential> {
  const row = await ctx.db.query.aiProviderCredential.findFirst({
    where: and(
      eq(aiProviderCredential.id, id),
      eq(aiProviderCredential.organizationId, ctx.orgId),
    ),
  });

  if (!row) {
    throw notFoundError();
  }

  return row;
}

/** Switching a broken key off and on must not skip the connection test. */
function getEnabledStatus({
  consecutiveFailures,
  lastTestResult,
}: AiProviderCredential): AiCredentialStatus {
  if (consecutiveFailures >= getByokConfig().failureLimit) {
    return "failing";
  }

  return lastTestResult === "success" ? "active" : "untested";
}

function assertCredentialIsActive(credential: AiProviderCredential) {
  if (credential.status !== "active") {
    throw badRequestError("Test this credential successfully before using it");
  }
}

/**
 * Makes sure a credential can run the chosen model for a use case, so a
 * mistyped or unsuitable model is never saved.
 */
async function assertModelWorksForUseCase(
  ctx: { db: AiProviderRouterContext["db"]; orgId: string; userId: string },
  credential: AiProviderCredential,
  useCase: AiUseCase,
  model: string,
): Promise<void> {
  assertCredentialIsActive(credential);

  if (!supportsAiUseCase(credential.provider, useCase)) {
    throw badRequestError(
      `${getByokProvider(credential.provider).name} can only be used for decisions`,
    );
  }

  await enforceRateLimit.AI_CREDENTIAL_TEST(
    aiCredentialRateLimitIdentifier(ctx),
  );

  let secret: string;
  try {
    secret = await decryptCredentialSecret(credential);
  } catch {
    throw badRequestError(
      "The saved credential could not be read. Replace the key.",
    );
  }

  const result = await withRedactedSecret(secret, () =>
    testAiProviderConnection({
      provider: credential.provider,
      secret,
      model,
      accountId: credential.accountId ?? undefined,
      baseUrl: credential.baseUrl ?? undefined,
    }),
  );

  if (!result.ok) {
    await recordAiProviderAudit(auditContext(ctx, ctx.db), {
      action: "set_use_case_model",
      result: "failure",
      provider: credential.provider,
      credentialId: credential.id,
      errorCode: result.errorCode,
    });
    throw badRequestError(result.message);
  }
}

async function withRedactedSecret<T>(
  secret: string,
  run: () => Promise<T>,
): Promise<T> {
  registerSensitiveValue(secret);
  try {
    return await run();
  } finally {
    forgetSensitiveValue(secret);
  }
}

type NormalizedConnectionFields = {
  accountId: string | null;
  baseUrl: string | null;
};

/**
 * Validates the provider-specific fields and normalizes the base URL.
 * Throws a BAD_REQUEST with a safe message.
 */
async function normalizeConnectionFields(params: {
  provider: AiProviderCredential["provider"];
  accountId?: string;
  baseUrl?: string;
}): Promise<NormalizedConnectionFields> {
  if (params.provider === "custom") {
    if (params.accountId) {
      throw badRequestError("The Custom provider does not take an account id");
    }

    if (!params.baseUrl) {
      throw badRequestError("A base URL is required for the Custom provider");
    }

    try {
      const safeUrl = await assertSafeAiBaseUrl(params.baseUrl);

      if (safeUrl.search || safeUrl.hash) {
        throw badRequestError(
          "The base URL must not include a query string or fragment",
        );
      }

      return {
        accountId: null,
        baseUrl: safeUrl.toString().replace(/\/+$/, ""),
      };
    } catch (error) {
      if (error instanceof TRPCError) {
        throw error;
      }

      throw badRequestError(
        error instanceof Error ? error.message : "The base URL is not allowed",
      );
    }
  }

  if (params.provider === "cloudflare") {
    if (params.baseUrl) {
      throw badRequestError("Cloudflare Workers AI does not take a base URL");
    }

    if (!params.accountId) {
      throw badRequestError(
        "A Cloudflare account id is required for Workers AI",
      );
    }

    if (!ACCOUNT_ID_PATTERN.test(params.accountId)) {
      throw badRequestError(
        "The Cloudflare account id must be 32 hexadecimal characters",
      );
    }

    return {
      accountId: params.accountId.toLowerCase(),
      baseUrl: null,
    };
  }

  if (params.accountId || params.baseUrl) {
    throw badRequestError(
      "This provider does not take an account id or base URL",
    );
  }

  return { accountId: null, baseUrl: null };
}

function useCasePatch(
  useCase: "chat" | "decisions" | "background",
  credentialId: string | null,
  model: string | null,
): Partial<OrganizationAiSettings> {
  const updatedAt = new Date();

  switch (useCase) {
    case "chat":
      return { chatCredentialId: credentialId, chatModel: model, updatedAt };
    case "decisions":
      return {
        decisionsCredentialId: credentialId,
        decisionsModel: model,
        updatedAt,
      };
    case "background":
      return {
        backgroundCredentialId: credentialId,
        backgroundModel: model,
        updatedAt,
      };
  }
}

function aiCredentialRateLimitIdentifier(ctx: {
  orgId: string;
  userId: string;
}) {
  return `${ctx.orgId}:${ctx.userId}`;
}

function auditContext(
  ctx: { userId: string; orgId: string },
  db: AiProviderAuditDb,
) {
  return { db, userId: ctx.userId, orgId: ctx.orgId };
}

async function updateCredentialTestState(
  tx: AiProviderTx,
  params: {
    orgId: string;
    id: string;
    /** The wrapped key that was actually decrypted for this test. */
    wrappedDataKey: string;
    status: "active" | "failing";
    lastTestResult: string;
  },
) {
  const updatedAt = new Date();
  const testFields = {
    lastTestedAt: updatedAt,
    lastTestResult: params.lastTestResult,
    updatedAt,
    // Only a passing test ends a series of failed calls for a `failing` key.
    ...(params.status === "active" ? { consecutiveFailures: 0 } : {}),
  };

  // Only the exact key that was tested may change status. If the credential
  // was replaced while the test was in flight, the WHERE matches nothing and
  // the new key keeps its `untested` status.
  const [updated] = await tx
    .update(aiProviderCredential)
    .set({ status: params.status, ...testFields })
    .where(
      and(
        eq(aiProviderCredential.id, params.id),
        eq(aiProviderCredential.organizationId, params.orgId),
        eq(aiProviderCredential.wrappedDataKey, params.wrappedDataKey),
        ne(aiProviderCredential.status, "disabled"),
      ),
    )
    .returning({ id: aiProviderCredential.id });

  if (updated) {
    return;
  }

  // A disabled credential keeps its status no matter what the test says, but
  // the test outcome is still recorded. The same stale-key guard applies.
  await tx
    .update(aiProviderCredential)
    .set(testFields)
    .where(
      and(
        eq(aiProviderCredential.id, params.id),
        eq(aiProviderCredential.organizationId, params.orgId),
        eq(aiProviderCredential.wrappedDataKey, params.wrappedDataKey),
        eq(aiProviderCredential.status, "disabled"),
      ),
    );
}

export const aiProviderRouter = createTRPCRouter({
  /**
   * Lists connected providers without any secret material, plus the model
   * selected for each use case and how often ConvoForm's default model had to
   * step in since yesterday (UTC).
   */
  list: orgProtectedProcedure.query(async ({ ctx }) => {
    const [credentials, settings, fallbackDays] = await Promise.all([
      ctx.db.query.aiProviderCredential.findMany({
        where: eq(aiProviderCredential.organizationId, ctx.orgId),
        orderBy: (table, { desc }) => [desc(table.createdAt)],
        columns: {
          encryptedSecret: false,
          iv: false,
          wrappedDataKey: false,
          keyVersion: false,
        },
      }),
      ctx.db.query.organizationAiSettings.findFirst({
        where: eq(organizationAiSettings.organizationId, ctx.orgId),
      }),
      ctx.db.query.aiFallbackUsage.findMany({
        columns: { callCount: true },
        where: and(
          eq(aiFallbackUsage.organizationId, ctx.orgId),
          gte(aiFallbackUsage.day, getYesterday()),
        ),
      }),
    ]);

    const creatorIds = [...new Set(credentials.map((row) => row.createdBy))];
    const creators = creatorIds.length
      ? await ctx.db.query.user.findMany({
          columns: { id: true, name: true },
          where: inArray(user.id, creatorIds),
        })
      : [];

    return {
      credentials: credentials.map((row) => ({
        ...toPublicCredential(row),
        createdByName:
          creators.find(({ id }) => id === row.createdBy)?.name ?? null,
      })),
      settings: toPublicSettings(settings),
      recentFallbackCount: fallbackDays.reduce(
        (total, { callCount }) => total + callCount,
        0,
      ),
    };
  }),

  /**
   * Stores a new credential. It starts as `untested` and only becomes `active`
   * after a successful `test`.
   */
  create: orgPermissionProcedure({ aiProvider: ["manage"] })
    .input(createInputSchema)
    .mutation(async ({ ctx, input }) => {
      await enforceRateLimit.CORE_CREATE(aiCredentialRateLimitIdentifier(ctx));

      const connection = await normalizeConnectionFields(input);

      return withRedactedSecret(input.secret, async () => {
        const ciphertext = await encryptAiCredentialSecret({
          secret: input.secret,
          organizationId: ctx.orgId,
          provider: input.provider,
          masterKey: getCurrentAiCredentialMasterKey(),
          keyVersion: getCurrentAiCredentialKeyVersion(),
        });

        return ctx.db.transaction(async (tx) => {
          let row: AiProviderCredential | undefined;
          try {
            [row] = await tx
              .insert(aiProviderCredential)
              .values({
                organizationId: ctx.orgId,
                provider: input.provider,
                label: input.label,
                baseUrl: connection.baseUrl,
                accountId: connection.accountId,
                encryptedSecret: ciphertext.encryptedSecret,
                iv: ciphertext.iv,
                wrappedDataKey: ciphertext.wrappedDataKey,
                keyVersion: ciphertext.keyVersion,
                last4: getAiCredentialLast4(input.secret),
                status: "untested",
                createdBy: ctx.userId,
              })
              .returning();
          } catch {
            throw new TRPCError({
              code: "INTERNAL_SERVER_ERROR",
              message: "Could not save the AI provider credential",
            });
          }

          if (!row) {
            throw new TRPCError({
              code: "INTERNAL_SERVER_ERROR",
              message: "Could not save the AI provider credential",
            });
          }

          await recordAiProviderAudit(auditContext(ctx, tx), {
            action: "create",
            result: "success",
            provider: row.provider,
            credentialId: row.id,
          });

          return toPublicCredential(row);
        });
      });
    }),

  /**
   * Replaces the secret and/or label. The credential goes back to `untested`
   * because the new secret has not been verified yet.
   */
  replace: orgPermissionProcedure({ aiProvider: ["manage"] })
    .input(replaceInputSchema)
    .mutation(async ({ ctx, input }) => {
      await enforceRateLimit.CORE_CREATE(aiCredentialRateLimitIdentifier(ctx));

      const existing = await getCredentialForOrg(ctx, input.id);

      const connection = await normalizeConnectionFields({
        provider: existing.provider,
        accountId: input.accountId ?? existing.accountId ?? undefined,
        baseUrl: input.baseUrl ?? existing.baseUrl ?? undefined,
      });

      return withRedactedSecret(input.secret, async () => {
        const ciphertext = await encryptAiCredentialSecret({
          secret: input.secret,
          organizationId: ctx.orgId,
          provider: existing.provider,
          masterKey: getCurrentAiCredentialMasterKey(),
          keyVersion: getCurrentAiCredentialKeyVersion(),
        });

        return ctx.db.transaction(async (tx) => {
          let row: AiProviderCredential | undefined;
          try {
            [row] = await tx
              .update(aiProviderCredential)
              .set({
                label: input.label ?? existing.label,
                baseUrl: connection.baseUrl,
                accountId: connection.accountId,
                encryptedSecret: ciphertext.encryptedSecret,
                iv: ciphertext.iv,
                wrappedDataKey: ciphertext.wrappedDataKey,
                keyVersion: ciphertext.keyVersion,
                last4: getAiCredentialLast4(input.secret),
                status: "untested",
                lastTestedAt: null,
                lastTestResult: null,
                consecutiveFailures: 0,
                lastFailureCode: null,
                lastFailureAt: null,
                updatedAt: new Date(),
              })
              .where(
                and(
                  eq(aiProviderCredential.id, existing.id),
                  eq(aiProviderCredential.organizationId, ctx.orgId),
                ),
              )
              .returning();
          } catch {
            throw new TRPCError({
              code: "INTERNAL_SERVER_ERROR",
              message: "Could not replace the AI provider credential",
            });
          }

          if (!row) {
            throw notFoundError();
          }

          await recordAiProviderAudit(auditContext(ctx, tx), {
            action: "replace",
            result: "success",
            provider: row.provider,
            credentialId: row.id,
          });

          return toPublicCredential(row);
        });
      });
    }),

  /**
   * Deletes a credential and clears every use-case selection that pointed at
   * it. The audit rows are intentionally kept.
   */
  delete: orgPermissionProcedure({ aiProvider: ["manage"] })
    .input(credentialIdInput)
    .mutation(async ({ ctx, input }) => {
      return ctx.db.transaction(async (tx) => {
        const existing = await getCredentialForOrg(
          { db: tx, orgId: ctx.orgId },
          input.id,
        );

        const settings = await tx.query.organizationAiSettings.findFirst({
          where: eq(organizationAiSettings.organizationId, ctx.orgId),
        });

        if (settings) {
          const patch: Partial<OrganizationAiSettings> = {};
          if (settings.chatCredentialId === existing.id) {
            patch.chatCredentialId = null;
            patch.chatModel = null;
          }
          if (settings.decisionsCredentialId === existing.id) {
            patch.decisionsCredentialId = null;
            patch.decisionsModel = null;
          }
          if (settings.backgroundCredentialId === existing.id) {
            patch.backgroundCredentialId = null;
            patch.backgroundModel = null;
          }

          if (Object.keys(patch).length > 0) {
            await tx
              .update(organizationAiSettings)
              .set({ ...patch, updatedAt: new Date() })
              .where(eq(organizationAiSettings.organizationId, ctx.orgId));
          }
        }

        await tx
          .delete(aiProviderCredential)
          .where(
            and(
              eq(aiProviderCredential.id, existing.id),
              eq(aiProviderCredential.organizationId, ctx.orgId),
            ),
          );

        await recordAiProviderAudit(auditContext(ctx, tx), {
          action: "delete",
          result: "success",
          provider: existing.provider,
          credentialId: existing.id,
        });

        return { success: true };
      });
    }),

  /**
   * Selects a provider credential and model for one use case, after testing
   * that the credential can run that model. `null` restores
   * the ConvoForm default for that use case.
   */
  setUseCaseModel: orgPermissionProcedure({ aiProvider: ["manage"] })
    .input(setUseCaseModelInputSchema)
    .mutation(async ({ ctx, input }) => {
      let testedCredential: AiProviderCredential | undefined;

      if (input.credentialId) {
        if (!input.model) {
          throw badRequestError("A model is required for this credential");
        }

        testedCredential = await getCredentialForOrg(ctx, input.credentialId);
        // Called before the transaction so a slow provider cannot hold it open.
        await assertModelWorksForUseCase(
          ctx,
          testedCredential,
          input.useCase,
          input.model,
        );
      } else if (input.model) {
        throw badRequestError("Choose a credential when selecting a model");
      }

      return ctx.db.transaction(async (tx) => {
        let credential: AiProviderCredential | undefined;

        if (testedCredential) {
          credential = await getCredentialForOrg(
            { db: tx, orgId: ctx.orgId },
            testedCredential.id,
          );
          assertCredentialIsActive(credential);

          if (credential.wrappedDataKey !== testedCredential.wrappedDataKey) {
            throw badRequestError(
              "This key was replaced while the model was being tested. Try again.",
            );
          }
        }

        const patch = useCasePatch(
          input.useCase,
          input.credentialId,
          input.model,
        );

        const [updated] = await tx
          .insert(organizationAiSettings)
          .values({
            organizationId: ctx.orgId,
            ...patch,
          })
          .onConflictDoUpdate({
            target: organizationAiSettings.organizationId,
            set: patch,
          })
          .returning();

        await recordAiProviderAudit(auditContext(ctx, tx), {
          action: "set_use_case_model",
          result: "success",
          provider: credential?.provider ?? null,
          credentialId: credential?.id ?? null,
        });

        return toPublicSettings(updated);
      });
    }),

  /**
   * Activates or deactivates a credential. Inactive credentials are ignored
   * by BYOK resolution and do not count towards the beta-limit exemption.
   */
  setEnabled: orgPermissionProcedure({ aiProvider: ["manage"] })
    .input(setEnabledInputSchema)
    .mutation(async ({ ctx, input }) => {
      return ctx.db.transaction(async (tx) => {
        const existing = await getCredentialForOrg(
          { db: tx, orgId: ctx.orgId },
          input.id,
        );

        const status = input.enabled ? getEnabledStatus(existing) : "disabled";

        const [row] = await tx
          .update(aiProviderCredential)
          .set({ status, updatedAt: new Date() })
          .where(
            and(
              eq(aiProviderCredential.id, existing.id),
              eq(aiProviderCredential.organizationId, ctx.orgId),
            ),
          )
          .returning();

        if (!row) {
          throw notFoundError();
        }

        await recordAiProviderAudit(auditContext(ctx, tx), {
          action: input.enabled ? "activate" : "deactivate",
          result: "success",
          provider: row.provider,
          credentialId: row.id,
        });

        return toPublicCredential(row);
      });
    }),

  /**
   * Runs a small real call with a saved or not-yet-saved secret. With
   * `replaceId`, fields that are not sent come from the saved credential, as in
   * `replace`, and the saved credential itself does not change.
   *
   * A successful test is the only way a credential becomes `active`.
   */
  test: orgPermissionProcedure({ aiProvider: ["manage"] })
    .input(testInputSchema)
    .mutation(async ({ ctx, input }) => {
      await enforceRateLimit.AI_CREDENTIAL_TEST(
        aiCredentialRateLimitIdentifier(ctx),
      );

      if (input.id) {
        const existing = await getCredentialForOrg(ctx, input.id);

        // Remember which key was read. A replace while the test is in flight
        // must not let this result change the new key's status.
        const testedWrappedDataKey = existing.wrappedDataKey;

        let secret: string;
        try {
          secret = await decryptCredentialSecret(existing);
        } catch {
          const result = {
            ok: false,
            provider: existing.provider,
            errorCode: "invalid_configuration",
            message: "The saved credential could not be read. Replace the key.",
          } as const;

          await ctx.db.transaction(async (tx) => {
            await updateCredentialTestState(tx, {
              orgId: ctx.orgId,
              id: existing.id,
              wrappedDataKey: testedWrappedDataKey,
              status: "failing",
              lastTestResult: "decryption_failed",
            });

            await recordAiProviderAudit(auditContext(ctx, tx), {
              action: "test",
              result: "failure",
              provider: existing.provider,
              credentialId: existing.id,
              errorCode: "decryption_failed",
            });
          });

          return result;
        }

        const result = await withRedactedSecret(secret, () =>
          testAiProviderConnection({
            provider: existing.provider,
            secret,
            model: input.model,
            accountId: existing.accountId ?? undefined,
            baseUrl: existing.baseUrl ?? undefined,
          }),
        );

        // A missing or unsuitable model says nothing about the key, so it must
        // not mark a working key as failing.
        const isModelMissing =
          !input.model && !getByokProvider(existing.provider).defaultTestModel;
        const isModelProblem =
          isModelMissing ||
          (input.model !== undefined &&
            !result.ok &&
            (result.errorCode === "not_found" ||
              result.errorCode === "incomplete_response" ||
              result.errorCode === "structured_output_unsupported"));

        await ctx.db.transaction(async (tx) => {
          if (!isModelProblem) {
            await updateCredentialTestState(tx, {
              orgId: ctx.orgId,
              id: existing.id,
              wrappedDataKey: testedWrappedDataKey,
              status: result.ok ? "active" : "failing",
              lastTestResult: result.ok ? "success" : result.errorCode,
            });
          }

          await recordAiProviderAudit(auditContext(ctx, tx), {
            action: "test",
            result: result.ok ? "success" : "failure",
            provider: existing.provider,
            credentialId: existing.id,
            errorCode: result.ok ? null : result.errorCode,
          });
        });

        return result;
      }

      const replaced = input.replaceId
        ? await getCredentialForOrg(ctx, input.replaceId)
        : undefined;
      const provider = replaced?.provider ?? input.provider;
      const secret = input.secret;

      if (!provider || !secret) {
        throw badRequestError(
          "Provide either a saved credential id or a provider and secret",
        );
      }

      const validation = await validateUnsavedTestInput({
        provider,
        accountId: input.accountId ?? replaced?.accountId ?? undefined,
        baseUrl: input.baseUrl ?? replaced?.baseUrl ?? undefined,
      });

      if (!validation.ok) {
        await recordAiProviderAudit(ctx, {
          action: "test",
          result: "failure",
          provider,
          credentialId: null,
          errorCode: validation.result.errorCode,
        });

        return validation.result;
      }

      const result = await withRedactedSecret(secret, () =>
        testAiProviderConnection({
          provider,
          secret,
          model: input.model,
          accountId: validation.accountId,
          baseUrl: validation.baseUrl,
        }),
      );

      await recordAiProviderAudit(ctx, {
        action: "test",
        result: result.ok ? "success" : "failure",
        provider,
        credentialId: null,
        errorCode: result.ok ? null : result.errorCode,
      });

      return result;
    }),
});

type AiProviderConnectionTestFailure = Extract<
  AiProviderConnectionTestResult,
  { ok: false }
>;

async function validateUnsavedTestInput(params: {
  provider: AiProviderCredential["provider"];
  accountId?: string;
  baseUrl?: string;
}): Promise<
  | { ok: true; accountId?: string; baseUrl?: string }
  | { ok: false; result: AiProviderConnectionTestFailure }
> {
  try {
    const normalized = await normalizeConnectionFields(params);
    return {
      ok: true,
      accountId: normalized.accountId ?? undefined,
      baseUrl: normalized.baseUrl ?? undefined,
    };
  } catch (error) {
    return {
      ok: false,
      result: {
        ok: false,
        provider: params.provider,
        errorCode: "invalid_configuration",
        // Our own validation messages, such as "must use port 443".
        message:
          error instanceof TRPCError && error.code === "BAD_REQUEST"
            ? error.message
            : "This provider connection is not configured correctly.",
      },
    };
  }
}
