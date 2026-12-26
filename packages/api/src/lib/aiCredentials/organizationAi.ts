import { getByokConfig } from "@convoform/ai/src/byok/config";
import {
  type ByokHooks,
  ByokSecretError,
  type ByokSession,
  type OrganizationAi,
  type StoredAiCredential,
  type StoredAiSettings,
  createByokSession,
} from "@convoform/ai/src/byok/session";
import { decryptAiCredentialSecret } from "@convoform/common";
import { and, eq, lt, sql } from "@convoform/db";
import {
  aiFallbackUsage,
  aiProviderCredential,
  organizationAiSettings,
} from "@convoform/db/src/schema";
import { getLogger } from "@convoform/logger";
import type { ActionContext } from "../../types/actionContextType";
import {
  AiCredentialMasterKeyError,
  getAiCredentialMasterKey,
} from "./masterKeys";

const credentialColumns = {
  id: true,
  organizationId: true,
  provider: true,
  baseUrl: true,
  accountId: true,
  encryptedSecret: true,
  iv: true,
  wrappedDataKey: true,
  keyVersion: true,
  consecutiveFailures: true,
} as const;

const settingsColumns = {
  chatCredentialId: true,
  chatModel: true,
  decisionsCredentialId: true,
  decisionsModel: true,
  backgroundCredentialId: true,
  backgroundModel: true,
} as const;

/** Joins an organization's usable AI keys onto a form query. */
const organizationAiRelations = {
  aiProviderCredentials: {
    columns: credentialColumns,
    where: eq(aiProviderCredential.status, "active"),
  },
  organizationAiSettings: { columns: settingsColumns },
} as const;

type OrganizationAiRelations = typeof organizationAiRelations;

type OrganizationAiRow = {
  organizationId: string;
  aiProviderCredentials?: StoredAiCredential[];
  organizationAiSettings?: StoredAiSettings | null;
};

/**
 * Runs a form query with the owner's AI keys joined onto it, so loading them
 * costs no extra query. The keys come back next to the form and never on it:
 * the form is part of the conversation that is streamed to the browser.
 *
 * If the keys can't be read, the form is loaded without them.
 */
export async function findFormWithOrganizationAi<Row extends OrganizationAiRow>(
  findForm: (relations: OrganizationAiRelations) => Promise<Row | undefined>,
): Promise<
  | {
      form: Omit<Row, "aiProviderCredentials" | "organizationAiSettings">;
      organizationAi: OrganizationAi | null;
    }
  | undefined
> {
  let row: Row | undefined;

  try {
    row = await findForm(organizationAiRelations);
  } catch (error) {
    logReadFailure(error);
    row = await findForm({} as OrganizationAiRelations);
  }

  if (!row) {
    return undefined;
  }

  const {
    aiProviderCredentials,
    organizationAiSettings: settings,
    ...form
  } = row;

  return {
    form,
    organizationAi: toOrganizationAi(
      row.organizationId,
      aiProviderCredentials,
      settings,
    ),
  };
}

/**
 * Loads a form for a follow-up task. The request's session is reused when there
 * is one; otherwise the keys are joined onto this query.
 */
export async function findFormWithByokSession<Row extends OrganizationAiRow>(
  byok: ByokSession | null | undefined,
  findForm: (relations: OrganizationAiRelations) => Promise<Row | undefined>,
  ctx: ActionContext,
) {
  if (byok !== undefined) {
    return { form: await findForm({} as OrganizationAiRelations), byok };
  }

  const loaded = await findFormWithOrganizationAi(findForm);
  return {
    form: loaded?.form,
    byok: createOrganizationAiSession(loaded?.organizationAi ?? null, ctx),
  };
}

/** For callers that have no form query to join the keys onto. */
export async function getOrganizationAi(
  organizationId: string,
  ctx: ActionContext,
): Promise<OrganizationAi | null> {
  try {
    const [credentials, settings] = await Promise.all([
      ctx.db.query.aiProviderCredential.findMany({
        columns: credentialColumns,
        where: and(
          eq(aiProviderCredential.organizationId, organizationId),
          eq(aiProviderCredential.status, "active"),
        ),
      }),
      ctx.db.query.organizationAiSettings.findFirst({
        columns: settingsColumns,
        where: eq(organizationAiSettings.organizationId, organizationId),
      }),
    ]);
    return toOrganizationAi(organizationId, credentials, settings);
  } catch (error) {
    logReadFailure(error);
    return null;
  }
}

function toOrganizationAi(
  organizationId: string,
  credentials: StoredAiCredential[] | undefined,
  settings: StoredAiSettings | null | undefined,
): OrganizationAi | null {
  return credentials?.length && settings
    ? { organizationId, credentials, settings }
    : null;
}

function logReadFailure(error: unknown) {
  getLogger().error("byok:credentials_read_failed", {
    error: error instanceof Error ? error.message : String(error),
  });
}

/**
 * Prepares an organization's own keys for one request. Null means ConvoForm's
 * default models are used.
 */
export function createOrganizationAiSession(
  organizationAi: OrganizationAi | null,
  ctx: ActionContext,
): ByokSession | null {
  return createByokSession(organizationAi, createHooks(ctx));
}

/** The signed-in organization's own keys, for callers without a form. */
export async function getOrganizationAiSession(
  organizationId: string | null | undefined,
  ctx: ActionContext,
): Promise<ByokSession | null> {
  return organizationId
    ? createOrganizationAiSession(
        await getOrganizationAi(organizationId, ctx),
        ctx,
      )
    : null;
}

/**
 * True when Chat and Background both run on the organization's own active key.
 * Only then do the response and AI form generation limits not apply. Decisions
 * don't count: ConvoForm's default there does not use the shared Groq key.
 */
export function isOrgUsingByok(byok: ByokSession | null | undefined): boolean {
  return Boolean(byok?.getTarget("chat") && byok.getTarget("background"));
}

function createHooks({ db }: ActionContext): ByokHooks {
  return {
    decryptSecret: decryptStoredCredential,

    async reserveFallback(organizationId) {
      const { fallbackDailyLimit } = getByokConfig();
      if (fallbackDailyLimit === 0) {
        return false;
      }

      // One statement, so parallel calls can't pass the cap together.
      const [reserved] = await db
        .insert(aiFallbackUsage)
        .values({
          organizationId,
          day: new Date().toISOString().slice(0, 10),
          callCount: 1,
        })
        .onConflictDoUpdate({
          target: [aiFallbackUsage.organizationId, aiFallbackUsage.day],
          set: {
            callCount: sql`${aiFallbackUsage.callCount} + 1`,
            updatedAt: new Date(),
          },
          setWhere: lt(aiFallbackUsage.callCount, fallbackDailyLimit),
        })
        .returning({ id: aiFallbackUsage.id });

      return reserved !== undefined;
    },

    async recordFailure(credential, { code, countsTowardLimit }) {
      const now = new Date();
      const { failureLimit } = getByokConfig();

      await db
        .update(aiProviderCredential)
        .set({
          lastFailureCode: code,
          lastFailureAt: now,
          updatedAt: now,
          ...(countsTowardLimit
            ? {
                consecutiveFailures: sql`${aiProviderCredential.consecutiveFailures} + 1`,
                status: sql`case when ${aiProviderCredential.status} = 'active' and ${aiProviderCredential.consecutiveFailures} + 1 >= ${failureLimit} then 'failing' else ${aiProviderCredential.status} end`,
              }
            : {}),
        })
        .where(isSameKey(credential));
    },

    async resetFailures(credential) {
      await db
        .update(aiProviderCredential)
        .set({ consecutiveFailures: 0, updatedAt: new Date() })
        .where(isSameKey(credential));
    },
  };
}

/** A key that was replaced during the call must not get the old key's result. */
function isSameKey(credential: StoredAiCredential) {
  return and(
    eq(aiProviderCredential.id, credential.id),
    eq(aiProviderCredential.organizationId, credential.organizationId),
    eq(aiProviderCredential.wrappedDataKey, credential.wrappedDataKey),
  );
}

async function decryptStoredCredential(
  credential: StoredAiCredential,
): Promise<string> {
  try {
    return await decryptCredentialSecret(credential);
  } catch (error) {
    // A missing master key is our mistake, not a problem with the saved key.
    throw new ByokSecretError(!(error instanceof AiCredentialMasterKeyError));
  }
}

export async function decryptCredentialSecret(
  credential: Pick<
    StoredAiCredential,
    | "organizationId"
    | "provider"
    | "encryptedSecret"
    | "iv"
    | "wrappedDataKey"
    | "keyVersion"
  >,
): Promise<string> {
  return decryptAiCredentialSecret({
    ciphertext: {
      encryptedSecret: credential.encryptedSecret,
      iv: credential.iv,
      wrappedDataKey: credential.wrappedDataKey,
      keyVersion: credential.keyVersion,
    },
    organizationId: credential.organizationId,
    provider: credential.provider,
    masterKey: getAiCredentialMasterKey(credential.keyVersion),
  });
}
