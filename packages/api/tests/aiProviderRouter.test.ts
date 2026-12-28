import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";
import type { AiProviderConnectionTestResult } from "@convoform/ai";
import * as actualAnalytics from "@convoform/analytics";
import {
  aiProviderAudit,
  aiProviderCredential,
  organizationAiSettings,
} from "@convoform/db/src/schema";

const assertSafeAiBaseUrlMock = mock(async (url: string) => new URL(url));
const testAiProviderConnectionMock = mock(
  async (): Promise<AiProviderConnectionTestResult> => ({
    ok: true,
    provider: "openai",
    model: "gpt-6-luna",
  }),
);
const captureExceptionMock = mock(async () => undefined);
const coreCreateRateLimitMock = mock(async () => undefined);
const aiCredentialTestRateLimitMock = mock(async () => undefined);

// Only the DNS/network check is replaced so the router tests stay offline.
mock.module("../src/lib/aiCredentials/ssrf", () => ({
  assertSafeAiBaseUrl: assertSafeAiBaseUrlMock,
}));

mock.module("@convoform/rate-limiter", () => ({
  enforceRateLimit: {
    CORE_CREATE: coreCreateRateLimitMock,
    AI_CREDENTIAL_TEST: aiCredentialTestRateLimitMock,
  },
  isRateLimitError: () => false,
}));

mock.module("@convoform/analytics", () => ({
  ...actualAnalytics,
  analytics: {
    ...actualAnalytics.analytics,
    captureException: captureExceptionMock,
    track: mock(async () => undefined),
  },
}));

mock.module("../src/lib/aiCredentials/testProviderConnection", () => ({
  testAiProviderConnection: testAiProviderConnectionMock,
}));

import {
  decryptAiCredentialSecret,
  encryptAiCredentialSecret,
  getAiCredentialLast4,
} from "@convoform/common";
import { aiProviderRouter } from "../src/router/aiProvider";

const organizationId = "org_123";
const otherOrganizationId = "org_other";
const userId = "user_123";
const secret = "sk-fake-provider-key-1234567890";
const now = new Date("2026-11-14T10:00:00.000Z");

const masterKey = btoa(String.fromCharCode(...new Uint8Array(32).fill(7)));

function createCredential(overrides: Record<string, unknown> = {}) {
  return {
    id: "credential_1",
    organizationId,
    provider: "openai",
    label: "OpenAI production",
    baseUrl: null,
    accountId: null,
    encryptedSecret: "ciphertext",
    iv: "iv",
    wrappedDataKey: "1.iv.ciphertext",
    keyVersion: 1,
    last4: "7890",
    status: "active",
    consecutiveFailures: 0,
    lastTestedAt: now,
    lastTestResult: "success",
    createdBy: userId,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

async function createEncryptedCredential(
  overrides: Record<string, unknown> = {},
) {
  const ciphertext = await encryptAiCredentialSecret({
    secret,
    organizationId,
    provider: "openai",
    masterKey,
    keyVersion: 1,
  });

  return createCredential({
    ...ciphertext,
    last4: getAiCredentialLast4(secret),
    ...overrides,
  });
}

function createDbMock() {
  const state = {
    credential: null as Record<string, unknown> | null,
    memberRole: "owner" as string | null,
    credentials: [] as Record<string, unknown>[],
    settings: null as Record<string, unknown> | null,
    returningRow: undefined as Record<string, unknown> | undefined,
    inserted: [] as Array<{ table: unknown; values: unknown }>,
    updated: [] as Array<{ table: unknown; values: unknown }>,
    updateWheres: [] as Array<{ table: unknown; condition: unknown }>,
    /** When set, each `.returning()` consumes the next entry. */
    updateResults: null as unknown[][] | null,
    conflicts: [] as unknown[],
    deleted: [] as unknown[],
    auditRows: [] as Record<string, unknown>[],
    fallbackDays: [] as { callCount: number }[],
    lastFindManyArgs: undefined as unknown,
  };

  const credentialFindFirst = mock(async () => state.credential);
  const credentialFindMany = mock(async (args: unknown) => {
    state.lastFindManyArgs = args;
    return state.credentials;
  });
  const settingsFindFirst = mock(async () => state.settings);
  const memberFindFirst = mock(async () =>
    state.memberRole ? { role: state.memberRole } : undefined,
  );

  const insert = mock((table: unknown) => ({
    values: (values: unknown) => {
      state.inserted.push({ table, values });
      if (table === aiProviderAudit) {
        state.auditRows.push(values as Record<string, unknown>);
        return Promise.resolve();
      }
      return {
        returning: async () => (state.returningRow ? [state.returningRow] : []),
        onConflictDoUpdate: (args: unknown) => {
          state.conflicts.push(args);
          return {
            returning: async () =>
              state.returningRow ? [state.returningRow] : [],
          };
        },
      };
    },
  }));

  const update = mock((table: unknown) => ({
    set: (values: unknown) => {
      state.updated.push({ table, values });
      return {
        where: (condition: unknown) => {
          state.updateWheres.push({ table, condition });
          return {
            returning: async () => {
              if (state.updateResults) {
                return state.updateResults.shift() ?? [];
              }
              if (state.returningRow) {
                return [state.returningRow];
              }
              return state.credential ? [state.credential] : [];
            },
          };
        },
      };
    },
  }));

  const deleteMock = mock((table: unknown) => ({
    where: async () => {
      state.deleted.push(table);
    },
  }));

  const dbBase = {
    query: {
      aiProviderCredential: {
        findFirst: credentialFindFirst,
        findMany: credentialFindMany,
      },
      organizationAiSettings: {
        findFirst: settingsFindFirst,
      },
      organizationMember: {
        findFirst: memberFindFirst,
      },
      aiFallbackUsage: {
        findMany: async () => state.fallbackDays,
      },
      user: {
        findMany: async () => [{ id: userId, name: "Asha" }],
      },
    },
    insert,
    update,
    delete: deleteMock,
  };

  const transaction = mock(async (callback: (tx: typeof dbBase) => unknown) =>
    callback(dbBase),
  );

  const db = { ...dbBase, transaction };

  return {
    db,
    state,
    transaction,
    credentialFindFirst,
    credentialFindMany,
    settingsFindFirst,
    insert,
    update,
    deleteMock,
  };
}

function createCtx(
  db: ReturnType<typeof createDbMock>["db"],
  orgId = organizationId,
  orgRole: string | null = "owner",
) {
  return {
    db,
    auth: { userId, orgId, orgRole },
    orgId,
    userId,
    user: { primaryEmailAddress: { emailAddress: "owner@example.com" } },
  } as any;
}

beforeEach(() => {
  process.env.AI_CREDENTIALS_MASTER_KEY = masterKey;
  process.env.AI_CREDENTIALS_MASTER_KEY_VERSION = "1";
  assertSafeAiBaseUrlMock.mockClear();
  testAiProviderConnectionMock.mockClear();
  captureExceptionMock.mockClear();
  coreCreateRateLimitMock.mockClear();
  aiCredentialTestRateLimitMock.mockClear();
});

afterEach(() => {
  process.env.AI_CREDENTIALS_MASTER_KEY = undefined;
  process.env.AI_CREDENTIALS_MASTER_KEY_VERSION = undefined;
});

/** Extracts literal values and column names from a Drizzle condition. */
function collectCondition(condition: unknown) {
  const values: unknown[] = [];
  const columns: string[] = [];

  const walk = (chunk: unknown) => {
    if (!chunk || typeof chunk !== "object") {
      return;
    }

    const record = chunk as {
      constructor?: { name?: string };
      value?: unknown;
      table?: unknown;
      name?: unknown;
      column?: unknown;
      queryChunks?: unknown[];
    };

    if (record.constructor?.name === "Param") {
      values.push(record.value);
    }

    if (record.table && typeof record.name === "string") {
      columns.push(record.name);
    }

    // A mocked `eq` can hand back a plain `{ column, value }` object.
    const column = record.column as
      | { name?: unknown; table?: unknown }
      | undefined;
    if (column?.table && typeof column.name === "string") {
      columns.push(column.name);
      values.push(record.value);
    }

    if (Array.isArray(record.queryChunks)) {
      for (const child of record.queryChunks) {
        walk(child);
      }
    }
  };

  walk(condition);

  return { values, columns };
}

function credentialUpdates(dbMock: ReturnType<typeof createDbMock>) {
  return dbMock.state.updated.filter(
    (entry) => entry.table === aiProviderCredential,
  );
}

describe("aiProviderRouter", () => {
  describe("access", () => {
    const writes: Array<
      [string, (caller: ReturnType<typeof createCaller>) => Promise<unknown>]
    > = [
      [
        "create",
        (caller) => caller.create({ provider: "openai", label: "Key", secret }),
      ],
      ["replace", (caller) => caller.replace({ id: "credential_1", secret })],
      ["delete", (caller) => caller.delete({ id: "credential_1" })],
      [
        "setUseCaseModel",
        (caller) =>
          caller.setUseCaseModel({
            useCase: "chat",
            credentialId: null,
            model: null,
          }),
      ],
      [
        "setEnabled",
        (caller) => caller.setEnabled({ id: "credential_1", enabled: false }),
      ],
      ["test", (caller) => caller.test({ id: "credential_1" })],
    ];

    function createCaller(dbMock: ReturnType<typeof createDbMock>) {
      return aiProviderRouter.createCaller(
        createCtx(dbMock.db, organizationId, dbMock.state.memberRole),
      );
    }

    for (const [name, call] of writes) {
      it(`forbids a member from calling ${name}`, async () => {
        const dbMock = createDbMock();
        dbMock.state.memberRole = "member";
        dbMock.state.credential = createCredential();

        await expect(call(createCaller(dbMock))).rejects.toMatchObject({
          code: "FORBIDDEN",
        });
        expect(dbMock.insert).not.toHaveBeenCalled();
        expect(dbMock.update).not.toHaveBeenCalled();
        expect(dbMock.deleteMock).not.toHaveBeenCalled();
        expect(testAiProviderConnectionMock).not.toHaveBeenCalled();
      });
    }

    it("forbids a user without a membership", async () => {
      const dbMock = createDbMock();
      dbMock.state.memberRole = null;

      await expect(
        createCaller(dbMock).delete({ id: "credential_1" }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    });

    it("lets a member list credentials", async () => {
      const dbMock = createDbMock();
      dbMock.state.memberRole = "member";
      dbMock.state.credentials = [createCredential()];

      const result = await createCaller(dbMock).list();

      expect(result.credentials).toHaveLength(1);
    });

    for (const role of ["admin", "member,admin", "member, admin"]) {
      it(`lets the role "${role}" manage credentials`, async () => {
        const dbMock = createDbMock();
        dbMock.state.memberRole = role;
        dbMock.state.credential = createCredential();

        await expect(
          createCaller(dbMock).delete({ id: "credential_1" }),
        ).resolves.toEqual({ success: true });
      });
    }

    for (const role of ["member", "member,billing-admin"]) {
      it(`forbids the role "${role}" from managing credentials`, async () => {
        const dbMock = createDbMock();
        dbMock.state.memberRole = role;
        dbMock.state.credential = createCredential();

        await expect(
          createCaller(dbMock).delete({ id: "credential_1" }),
        ).rejects.toMatchObject({ code: "FORBIDDEN" });
        expect(dbMock.deleteMock).not.toHaveBeenCalled();
      });
    }
  });

  describe("list", () => {
    it("returns masked credentials without ciphertext or secret fields", async () => {
      const dbMock = createDbMock();
      dbMock.state.credentials = [createCredential()];
      dbMock.state.settings = {
        id: "settings_1",
        organizationId,
        chatCredentialId: "credential_1",
        chatModel: "gpt-6-luna",
        decisionsCredentialId: null,
        decisionsModel: null,
        backgroundCredentialId: null,
        backgroundModel: null,
        createdAt: now,
        updatedAt: now,
      };

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));
      const result = await caller.list();

      expect(result.credentials).toHaveLength(1);
      expect(result.credentials[0]).not.toHaveProperty("encryptedSecret");
      expect(result.credentials[0]).not.toHaveProperty("wrappedDataKey");
      expect(result.credentials[0]).not.toHaveProperty("iv");
      expect(result.credentials[0]).not.toHaveProperty("keyVersion");
      expect(result.credentials[0]).not.toHaveProperty("accountId");
      expect(result.credentials[0]).not.toHaveProperty("secret");
      expect(result.credentials[0]?.last4).toBe("7890");
      expect(result.settings.chat).toEqual({
        credentialId: "credential_1",
        model: "gpt-6-luna",
      });
      expect(dbMock.credentialFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          columns: expect.objectContaining({
            encryptedSecret: false,
            wrappedDataKey: false,
            iv: false,
            keyVersion: false,
          }),
        }),
      );
    });
  });

  describe("list for the settings page", () => {
    it("adds who connected a key and how often the default stepped in", async () => {
      const dbMock = createDbMock();
      dbMock.state.credentials = [
        createCredential({
          lastFailureCode: "rate_limited",
          lastFailureAt: now,
        }),
        createCredential({ id: "credential_2", createdBy: "user_gone" }),
      ];
      dbMock.state.fallbackDays = [{ callCount: 4 }, { callCount: 8 }];

      const result = await aiProviderRouter
        .createCaller(createCtx(dbMock.db))
        .list();

      expect(result.recentFallbackCount).toBe(12);
      expect(result.credentials[0]).toMatchObject({
        createdByName: "Asha",
        lastFailureCode: "rate_limited",
        lastFailureAt: now,
      });
      expect(result.credentials[1]?.createdByName).toBeNull();
    });
  });

  describe("create", () => {
    it("encrypts the secret, stores only last4 and writes an audit row", async () => {
      const dbMock = createDbMock();
      dbMock.state.returningRow = createCredential({
        status: "untested",
        lastTestedAt: null,
        lastTestResult: null,
      });

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));
      const result = await caller.create({
        provider: "openai",
        label: "OpenAI production",
        secret,
      });

      expect(result).not.toHaveProperty("encryptedSecret");
      expect(result).not.toHaveProperty("secret");
      expect(result.last4).toBe("7890");

      const inserted = dbMock.state.inserted.find(
        (entry) => entry.table === aiProviderCredential,
      );
      expect(inserted?.values).toMatchObject({
        organizationId,
        provider: "openai",
        label: "OpenAI production",
        last4: "7890",
        status: "untested",
        createdBy: userId,
      });
      const values = inserted?.values as Record<string, unknown>;
      expect(values.encryptedSecret).not.toBe(secret);
      expect(values.encryptedSecret).not.toContain(secret);
      expect(typeof values.wrappedDataKey).toBe("string");
      expect(values.keyVersion).toBe(1);

      // The stored ciphertext still decrypts to the original secret.
      const decrypted = await decryptAiCredentialSecret({
        ciphertext: {
          encryptedSecret: values.encryptedSecret as string,
          iv: values.iv as string,
          wrappedDataKey: values.wrappedDataKey as string,
          keyVersion: values.keyVersion as number,
        },
        organizationId,
        provider: "openai",
        masterKey,
      });
      expect(decrypted).toBe(secret);

      expect(dbMock.state.auditRows).toEqual([
        expect.objectContaining({
          organizationId,
          userId,
          credentialId: "credential_1",
          action: "create",
          result: "success",
          provider: "openai",
        }),
      ]);
      expect(dbMock.transaction).toHaveBeenCalledTimes(1);
      expect(coreCreateRateLimitMock).toHaveBeenCalledWith(
        `${organizationId}:${userId}`,
      );
    });

    it("normalizes a safe custom base URL", async () => {
      const dbMock = createDbMock();
      dbMock.state.returningRow = createCredential({
        provider: "custom",
        baseUrl: "https://llm.example.com/v1/",
        status: "untested",
      });

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));
      await caller.create({
        provider: "custom",
        label: "Gateway",
        secret,
        baseUrl: "https://llm.example.com/v1/",
      });

      expect(assertSafeAiBaseUrlMock).toHaveBeenCalledWith(
        "https://llm.example.com/v1/",
      );
      const inserted = dbMock.state.inserted.find(
        (entry) => entry.table === aiProviderCredential,
      );
      expect(inserted?.values).toMatchObject({
        baseUrl: "https://llm.example.com/v1",
      });
    });

    it("rejects an unsafe custom base URL before writing", async () => {
      const dbMock = createDbMock();
      assertSafeAiBaseUrlMock.mockRejectedValueOnce(
        new Error("AI provider base URL must use https"),
      );

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));

      await expect(
        caller.create({
          provider: "custom",
          label: "Gateway",
          secret,
          baseUrl: "http://internal.example.com/v1",
        }),
      ).rejects.toThrow("must use https");
      expect(dbMock.insert).not.toHaveBeenCalled();
    });

    it("requires an account id for Cloudflare", async () => {
      const dbMock = createDbMock();
      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));

      await expect(
        caller.create({
          provider: "cloudflare",
          label: "Cloudflare",
          secret,
        }),
      ).rejects.toThrow("account id is required");
      expect(dbMock.insert).not.toHaveBeenCalled();
    });

    it("rejects provider-specific fields that do not apply", async () => {
      const dbMock = createDbMock();
      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));

      await expect(
        caller.create({
          provider: "openai",
          label: "OpenAI",
          secret,
          baseUrl: "https://api.example.com/v1",
        }),
      ).rejects.toThrow("does not take an account id or base URL");
      expect(dbMock.insert).not.toHaveBeenCalled();
    });
  });

  describe("replace", () => {
    it("replaces the secret and resets the credential to untested", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = await createEncryptedCredential();
      dbMock.state.returningRow = createCredential({
        status: "untested",
        lastTestedAt: null,
        lastTestResult: null,
        last4: "cdef",
      });

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));
      const result = await caller.replace({
        id: "credential_1",
        secret: "sk-new-provider-key-abcdef",
      });

      expect(result.last4).toBe("cdef");
      const updated = dbMock.state.updated.find(
        (entry) => entry.table === aiProviderCredential,
      );
      expect(updated?.values).toMatchObject({
        status: "untested",
        lastTestedAt: null,
        lastTestResult: null,
        last4: "cdef",
      });
      const values = updated?.values as Record<string, unknown>;
      expect(values.encryptedSecret).not.toContain(
        "sk-new-provider-key-abcdef",
      );
      expect(dbMock.state.auditRows).toEqual([
        expect.objectContaining({ action: "replace", userId }),
      ]);
      expect(dbMock.transaction).toHaveBeenCalledTimes(1);
      expect(coreCreateRateLimitMock).toHaveBeenCalledWith(
        `${organizationId}:${userId}`,
      );
    });

    it("resets a credential selected for a use case to untested", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = createCredential({
        status: "active",
        lastTestResult: "success",
      });
      dbMock.state.settings = {
        id: "settings_1",
        organizationId,
        chatCredentialId: "credential_1",
        chatModel: "gpt-6-luna",
        decisionsCredentialId: null,
        decisionsModel: null,
        backgroundCredentialId: null,
        backgroundModel: null,
        createdAt: now,
        updatedAt: now,
      };
      dbMock.state.returningRow = createCredential({
        status: "untested",
        lastTestedAt: null,
        lastTestResult: null,
        last4: "cdef",
      });

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));
      const result = await caller.replace({
        id: "credential_1",
        secret: "sk-new-provider-key-abcdef",
      });

      // PR 2 may keep the chat selection pointing at this id, but must not
      // treat it as active until it is tested again.
      expect(result.status).toBe("untested");
      const updated = credentialUpdates(dbMock)[0];
      expect(updated?.values).toMatchObject({
        status: "untested",
        lastTestedAt: null,
        lastTestResult: null,
      });
      expect(
        dbMock.state.updated.some(
          (entry) => entry.table === organizationAiSettings,
        ),
      ).toBe(false);
    });

    it("rejects a credential from another organization", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = null;

      const caller = aiProviderRouter.createCaller(
        createCtx(dbMock.db, otherOrganizationId),
      );

      await expect(
        caller.replace({ id: "credential_1", secret }),
      ).rejects.toThrow("not found");
      expect(dbMock.update).not.toHaveBeenCalled();
    });
  });

  describe("delete", () => {
    it("deletes the credential and clears use-case selections", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = createCredential();
      dbMock.state.settings = {
        id: "settings_1",
        organizationId,
        chatCredentialId: "credential_1",
        chatModel: "gpt-6-luna",
        decisionsCredentialId: "other_credential",
        decisionsModel: "gpt-6-luna",
        backgroundCredentialId: "credential_1",
        backgroundModel: "gpt-6-sol",
        createdAt: now,
        updatedAt: now,
      };

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));
      const result = await caller.delete({ id: "credential_1" });

      expect(result).toEqual({ success: true });
      expect(dbMock.deleteMock).toHaveBeenCalledWith(aiProviderCredential);
      const settingsUpdate = dbMock.state.updated.find(
        (entry) => entry.table === organizationAiSettings,
      );
      expect(settingsUpdate?.values).toMatchObject({
        chatCredentialId: null,
        chatModel: null,
        backgroundCredentialId: null,
        backgroundModel: null,
      });
      expect(settingsUpdate?.values).not.toHaveProperty(
        "decisionsCredentialId",
      );
      expect(dbMock.state.auditRows).toEqual([
        expect.objectContaining({ action: "delete", userId }),
      ]);
      expect(dbMock.transaction).toHaveBeenCalledTimes(1);
    });

    it("rejects a credential from another organization", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = null;

      const caller = aiProviderRouter.createCaller(
        createCtx(dbMock.db, otherOrganizationId),
      );

      await expect(caller.delete({ id: "credential_1" })).rejects.toThrow(
        "not found",
      );
      expect(dbMock.deleteMock).not.toHaveBeenCalled();
    });
  });

  describe("setUseCaseModel", () => {
    it("stores the selected credential and model after a successful test", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = await createEncryptedCredential({
        status: "active",
      });
      dbMock.state.settings = null;
      dbMock.state.returningRow = {
        id: "settings_1",
        organizationId,
        chatCredentialId: "credential_1",
        chatModel: "gpt-6-luna",
      };

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));
      const result = await caller.setUseCaseModel({
        useCase: "chat",
        credentialId: "credential_1",
        model: "gpt-6-luna",
      });

      expect(result.chat).toEqual({
        credentialId: "credential_1",
        model: "gpt-6-luna",
      });
      const inserted = dbMock.state.inserted.find(
        (entry) => entry.table === organizationAiSettings,
      );
      expect(inserted?.values).toMatchObject({
        organizationId,
        chatCredentialId: "credential_1",
        chatModel: "gpt-6-luna",
      });
      expect(dbMock.state.conflicts).toEqual([
        expect.objectContaining({
          target: organizationAiSettings.organizationId,
        }),
      ]);
      expect(dbMock.state.auditRows).toEqual([
        expect.objectContaining({
          action: "set_use_case_model",
          credentialId: "credential_1",
          provider: "openai",
          userId,
        }),
      ]);
      expect(dbMock.transaction).toHaveBeenCalledTimes(1);
    });

    it("rejects an untested credential", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = createCredential({ status: "untested" });

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));

      await expect(
        caller.setUseCaseModel({
          useCase: "chat",
          credentialId: "credential_1",
          model: "gpt-6-luna",
        }),
      ).rejects.toThrow("Test this credential successfully");
      expect(dbMock.insert).not.toHaveBeenCalled();
    });

    it("does not save a model that the provider cannot find", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = await createEncryptedCredential();
      testAiProviderConnectionMock.mockImplementationOnce(async () => ({
        ok: false,
        provider: "openai",
        errorCode: "not_found",
        message: "The provider could not find the requested model.",
      }));

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));

      await expect(
        caller.setUseCaseModel({
          useCase: "chat",
          credentialId: "credential_1",
          model: "gpt-6-lunaa",
        }),
      ).rejects.toThrow("could not find the requested model");
      expect(testAiProviderConnectionMock).toHaveBeenCalledWith(
        expect.objectContaining({ model: "gpt-6-lunaa", secret }),
      );
      expect(dbMock.transaction).not.toHaveBeenCalled();
      expect(credentialUpdates(dbMock)).toHaveLength(0);
      expect(dbMock.state.auditRows).toEqual([
        expect.objectContaining({
          action: "set_use_case_model",
          result: "failure",
          errorCode: "not_found",
        }),
      ]);
    });

    it("only allows a Cloudflare credential for decisions", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = createCredential({
        ...(await encryptAiCredentialSecret({
          secret,
          organizationId,
          provider: "cloudflare",
          masterKey,
          keyVersion: 1,
        })),
        provider: "cloudflare",
        accountId: "0123456789abcdef0123456789abcdef",
      });
      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));
      const selection = {
        credentialId: "credential_1",
        model: "@cf/cloudflare/clef-flash",
      };

      for (const useCase of ["chat", "background"] as const) {
        await expect(
          caller.setUseCaseModel({ useCase, ...selection }),
        ).rejects.toThrow("can only be used for decisions");
      }
      expect(testAiProviderConnectionMock).not.toHaveBeenCalled();

      dbMock.state.returningRow = { decisionsCredentialId: "credential_1" };
      await caller.setUseCaseModel({ useCase: "decisions", ...selection });
      expect(testAiProviderConnectionMock).toHaveBeenCalledTimes(1);
    });

    it("does not save a key that was replaced during the model test", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = await createEncryptedCredential();
      testAiProviderConnectionMock.mockImplementationOnce(async () => {
        dbMock.state.credential = createCredential({
          wrappedDataKey: "1.new.key",
        });
        return { ok: true, provider: "openai", model: "gpt-6-luna" };
      });

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));

      await expect(
        caller.setUseCaseModel({
          useCase: "chat",
          credentialId: "credential_1",
          model: "gpt-6-luna",
        }),
      ).rejects.toThrow("replaced while the model was being tested");
      expect(dbMock.insert).not.toHaveBeenCalled();
    });

    it("rejects a model without a credential", async () => {
      const dbMock = createDbMock();
      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));

      await expect(
        caller.setUseCaseModel({
          useCase: "chat",
          credentialId: null,
          model: "gpt-6-luna",
        }),
      ).rejects.toThrow("Choose a credential");
    });

    it("rejects a credential from another organization", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = null;

      const caller = aiProviderRouter.createCaller(
        createCtx(dbMock.db, otherOrganizationId),
      );

      await expect(
        caller.setUseCaseModel({
          useCase: "chat",
          credentialId: "credential_1",
          model: "gpt-6-luna",
        }),
      ).rejects.toThrow("not found");
    });
  });

  describe("setEnabled", () => {
    it("deactivates a credential", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = createCredential();
      dbMock.state.returningRow = createCredential({ status: "disabled" });

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));
      const result = await caller.setEnabled({
        id: "credential_1",
        enabled: false,
      });

      expect(result.status).toBe("disabled");
      expect(dbMock.state.auditRows).toEqual([
        expect.objectContaining({ action: "deactivate", userId }),
      ]);
      expect(dbMock.transaction).toHaveBeenCalledTimes(1);
    });

    it("reactivates only a previously tested credential", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = createCredential({
        status: "disabled",
        lastTestResult: "success",
      });
      dbMock.state.returningRow = createCredential({ status: "active" });

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));
      await caller.setEnabled({ id: "credential_1", enabled: true });

      const updated = dbMock.state.updated.find(
        (entry) => entry.table === aiProviderCredential,
      );
      expect(updated?.values).toMatchObject({ status: "active" });
      expect(dbMock.state.auditRows).toEqual([
        expect.objectContaining({ action: "activate" }),
      ]);
    });

    it("does not activate an untested credential", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = createCredential({
        status: "disabled",
        lastTestResult: null,
      });
      dbMock.state.returningRow = createCredential({ status: "untested" });

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));
      await caller.setEnabled({ id: "credential_1", enabled: true });

      const updated = dbMock.state.updated.find(
        (entry) => entry.table === aiProviderCredential,
      );
      expect(updated?.values).toMatchObject({ status: "untested" });
    });
  });

  describe("a failing credential", () => {
    it("stays failing when it is switched off and on again", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = createCredential({
        status: "disabled",
        lastTestResult: "success",
        consecutiveFailures: 5,
      });

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));
      await caller.setEnabled({ id: "credential_1", enabled: true });

      expect(credentialUpdates(dbMock)[0]?.values).toMatchObject({
        status: "failing",
      });
    });

    it("becomes active again after a passing test", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = await createEncryptedCredential({
        status: "failing",
        consecutiveFailures: 5,
      });

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));
      await caller.test({ id: "credential_1" });

      expect(credentialUpdates(dbMock)[0]?.values).toMatchObject({
        status: "active",
        consecutiveFailures: 0,
      });
    });

    it("starts from zero with a new key", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = await createEncryptedCredential({
        status: "failing",
        consecutiveFailures: 5,
      });

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));
      await caller.replace({ id: "credential_1", secret });

      expect(credentialUpdates(dbMock)[0]?.values).toMatchObject({
        status: "untested",
        consecutiveFailures: 0,
        lastFailureCode: null,
      });
    });
  });

  describe("test", () => {
    it("activates a saved credential after a successful test", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = await createEncryptedCredential();

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));
      const result = await caller.test({ id: "credential_1" });

      expect(result).toMatchObject({ ok: true, provider: "openai" });
      expect(testAiProviderConnectionMock).toHaveBeenCalledWith({
        provider: "openai",
        secret,
        model: undefined,
        accountId: undefined,
        baseUrl: undefined,
      });
      const updated = dbMock.state.updated.find(
        (entry) => entry.table === aiProviderCredential,
      );
      expect(updated?.values).toMatchObject({
        status: "active",
        lastTestResult: "success",
      });
      expect(dbMock.state.auditRows).toEqual([
        expect.objectContaining({
          action: "test",
          result: "success",
          credentialId: "credential_1",
          userId,
        }),
      ]);
      expect(dbMock.transaction).toHaveBeenCalledTimes(1);
      expect(aiCredentialTestRateLimitMock).toHaveBeenCalledWith(
        `${organizationId}:${userId}`,
      );
    });

    it("keeps a working key active when a specific model is unsuitable", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = await createEncryptedCredential();
      testAiProviderConnectionMock.mockImplementationOnce(async () => ({
        ok: false,
        provider: "openai",
        errorCode: "structured_output_unsupported",
        message: "Choose another model.",
      }));

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));
      const result = await caller.test({
        id: "credential_1",
        model: "text-only-model",
      });

      expect(result.ok).toBe(false);
      expect(credentialUpdates(dbMock)).toHaveLength(0);
      expect(dbMock.state.auditRows).toEqual([
        expect.objectContaining({ action: "test", result: "failure" }),
      ]);
    });

    it("keeps a custom key active when no model was given", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = createCredential({
        ...(await encryptAiCredentialSecret({
          secret,
          organizationId,
          provider: "custom",
          masterKey,
          keyVersion: 1,
        })),
        provider: "custom",
        baseUrl: "https://llm.example.com/v1",
      });
      testAiProviderConnectionMock.mockImplementationOnce(async () => ({
        ok: false,
        provider: "custom",
        errorCode: "invalid_configuration",
        message: "Enter a model name to test this provider.",
      }));

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));
      const result = await caller.test({ id: "credential_1" });

      expect(result.ok).toBe(false);
      expect(credentialUpdates(dbMock)).toHaveLength(0);
    });

    it("records the result but keeps a disabled credential disabled", async () => {
      const dbMock = createDbMock();
      const disabled = await createEncryptedCredential({ status: "disabled" });
      dbMock.state.credential = disabled;
      // The status update is guarded by `status <> 'disabled'`, so it matches
      // no row; the fallback update only records the test outcome.
      dbMock.state.updateResults = [[], [disabled]];

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));
      const result = await caller.test({ id: "credential_1" });

      expect(result).toMatchObject({ ok: true });

      const updates = credentialUpdates(dbMock);
      expect(updates).toHaveLength(2);
      const [statusUpdate, testStateUpdate] = updates;
      expect(statusUpdate?.values).toMatchObject({ status: "active" });
      expect(testStateUpdate?.values).toMatchObject({
        lastTestResult: "success",
      });
      expect(testStateUpdate?.values).toHaveProperty("lastTestedAt");
      expect(testStateUpdate?.values).not.toHaveProperty("status");

      const statusWhere = collectCondition(
        dbMock.state.updateWheres[0]?.condition,
      );
      expect(statusWhere.columns).toContain("wrappedDataKey");
      expect(statusWhere.values).toContain(disabled.wrappedDataKey);
      expect(statusWhere.columns).toContain("status");
      expect(statusWhere.values).toContain("disabled");

      const fallbackWhere = collectCondition(
        dbMock.state.updateWheres[1]?.condition,
      );
      expect(fallbackWhere.columns).toContain("wrappedDataKey");
      expect(fallbackWhere.values).toContain(disabled.wrappedDataKey);

      expect(dbMock.state.auditRows).toEqual([
        expect.objectContaining({
          action: "test",
          result: "success",
          credentialId: "credential_1",
        }),
      ]);
    });

    it("does not activate a credential replaced while the test was in flight", async () => {
      const dbMock = createDbMock();
      const tested = await createEncryptedCredential();
      const replacement = await createEncryptedCredential({
        status: "untested",
        lastTestedAt: null,
        lastTestResult: null,
      });
      dbMock.state.credential = tested;
      // The replacement key no longer matches the guarded UPDATE.
      dbMock.state.updateResults = [[]];

      testAiProviderConnectionMock.mockImplementationOnce(async () => {
        dbMock.state.credential = replacement;
        return { ok: true, provider: "openai", model: "gpt-6-luna" };
      });

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));
      const result = await caller.test({ id: "credential_1" });

      expect(result).toMatchObject({ ok: true });
      expect((dbMock.state.credential as Record<string, unknown>).status).toBe(
        "untested",
      );

      const guard = collectCondition(dbMock.state.updateWheres[0]?.condition);
      expect(guard.columns).toContain("wrappedDataKey");
      expect(guard.values).toContain(tested.wrappedDataKey);
      expect(guard.values).not.toContain(replacement.wrappedDataKey);
    });

    it("does not mark a replaced key as failing after a decryption failure", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = createCredential({
        encryptedSecret: "not-valid-ciphertext",
        iv: "not-valid-iv",
        wrappedDataKey: "1.not.valid",
      });
      // A replace happened before the failure update: the guarded WHERE
      // matches no row and the replacement key keeps its status.
      dbMock.state.updateResults = [[]];

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));
      const result = await caller.test({ id: "credential_1" });

      expect(result).toMatchObject({
        ok: false,
        errorCode: "invalid_configuration",
      });

      const guard = collectCondition(dbMock.state.updateWheres[0]?.condition);
      expect(guard.columns).toContain("wrappedDataKey");
      expect(guard.values).toContain("1.not.valid");
    });

    it("marks a failing credential and records a safe error code", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = await createEncryptedCredential();
      testAiProviderConnectionMock.mockResolvedValueOnce({
        ok: false,
        provider: "openai",
        errorCode: "invalid_credentials",
        message: "The provider rejected this API key.",
      });

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));
      const result = await caller.test({ id: "credential_1" });

      expect(result).toMatchObject({
        ok: false,
        errorCode: "invalid_credentials",
      });
      const updated = dbMock.state.updated.find(
        (entry) => entry.table === aiProviderCredential,
      );
      expect(updated?.values).toMatchObject({
        status: "failing",
        lastTestResult: "invalid_credentials",
      });
      expect(dbMock.state.auditRows).toEqual([
        expect.objectContaining({
          action: "test",
          result: "failure",
          errorCode: "invalid_credentials",
        }),
      ]);
    });

    it("falls back to a failure result when the stored secret cannot be decrypted", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = createCredential({
        encryptedSecret: "not-valid-ciphertext",
        iv: "not-valid-iv",
        wrappedDataKey: "1.not.valid",
      });

      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));
      const result = await caller.test({ id: "credential_1" });

      expect(result).toMatchObject({
        ok: false,
        errorCode: "invalid_configuration",
      });
      expect(testAiProviderConnectionMock).not.toHaveBeenCalled();
      const updated = dbMock.state.updated.find(
        (entry) => entry.table === aiProviderCredential,
      );
      expect(updated?.values).toMatchObject({
        status: "failing",
        lastTestResult: "decryption_failed",
      });
      expect(dbMock.state.auditRows).toEqual([
        expect.objectContaining({
          action: "test",
          result: "failure",
          errorCode: "decryption_failed",
        }),
      ]);
      expect(dbMock.transaction).toHaveBeenCalledTimes(1);
    });

    it("rejects a saved credential from another organization", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = null;

      const caller = aiProviderRouter.createCaller(
        createCtx(dbMock.db, otherOrganizationId),
      );

      await expect(caller.test({ id: "credential_1" })).rejects.toThrow(
        "not found",
      );
      expect(testAiProviderConnectionMock).not.toHaveBeenCalled();
    });

    it("rejects mixing a saved credential id with a plaintext secret", async () => {
      const dbMock = createDbMock();
      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));

      await expect(caller.test({ id: "credential_1", secret })).rejects.toThrow(
        "Provide either a saved credential id",
      );
      expect(testAiProviderConnectionMock).not.toHaveBeenCalled();
    });

    it("tests an unsaved secret without storing it", async () => {
      const dbMock = createDbMock();
      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));

      const result = await caller.test({ provider: "openai", secret });

      expect(result).toMatchObject({ ok: true, provider: "openai" });
      expect(dbMock.insert).toHaveBeenCalledTimes(1);
      expect(dbMock.state.auditRows).toEqual([
        expect.objectContaining({
          action: "test",
          result: "success",
          credentialId: null,
          provider: "openai",
          userId,
        }),
      ]);
      const audit = dbMock.state.auditRows[0] as Record<string, unknown>;
      expect(JSON.stringify(audit)).not.toContain(secret);
      expect(aiCredentialTestRateLimitMock).toHaveBeenCalledWith(
        `${organizationId}:${userId}`,
      );
    });

    describe("a new key for a saved Cloudflare credential", () => {
      const savedAccountId = "a".repeat(32);

      async function createCloudflareDb() {
        const dbMock = createDbMock();
        dbMock.state.credential = createCredential({
          provider: "cloudflare",
          accountId: savedAccountId,
        });
        return dbMock;
      }

      it("uses the saved account id and changes nothing", async () => {
        const dbMock = await createCloudflareDb();
        const result = await aiProviderRouter
          .createCaller(createCtx(dbMock.db))
          .test({ replaceId: "credential_1", secret });

        expect(result).toMatchObject({ ok: true });
        expect(testAiProviderConnectionMock).toHaveBeenCalledWith({
          provider: "cloudflare",
          secret,
          model: undefined,
          accountId: savedAccountId,
          baseUrl: undefined,
        });
        expect(dbMock.state.updated).toHaveLength(0);
        expect(JSON.stringify(result)).not.toContain(savedAccountId);
      });

      it("prefers an account id that was sent", async () => {
        const dbMock = await createCloudflareDb();
        const accountId = "b".repeat(32);
        await aiProviderRouter
          .createCaller(createCtx(dbMock.db))
          .test({ replaceId: "credential_1", secret, accountId });

        expect(testAiProviderConnectionMock).toHaveBeenCalledWith(
          expect.objectContaining({ accountId }),
        );
      });

      it("keeps the saved account id when the key is replaced", async () => {
        const dbMock = await createCloudflareDb();
        await aiProviderRouter
          .createCaller(createCtx(dbMock.db))
          .replace({ id: "credential_1", secret });

        expect(credentialUpdates(dbMock)[0]?.values).toMatchObject({
          accountId: savedAccountId,
          status: "untested",
        });
      });

      it("needs the new secret, and a credential of this organization", async () => {
        const caller = aiProviderRouter.createCaller(
          createCtx(createDbMock().db),
        );

        await expect(
          caller.test({ replaceId: "credential_1" }),
        ).rejects.toMatchObject({ code: "BAD_REQUEST" });
        await expect(
          caller.test({
            replaceId: "credential_1",
            provider: "openai",
            secret,
          }),
        ).rejects.toMatchObject({ code: "BAD_REQUEST" });
        await expect(
          caller.test({ replaceId: "credential_of_other_org", secret }),
        ).rejects.toMatchObject({ code: "NOT_FOUND" });
        expect(testAiProviderConnectionMock).not.toHaveBeenCalled();
      });
    });

    it("rejects an unsaved custom test without a base URL", async () => {
      const dbMock = createDbMock();
      const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));

      const result = await caller.test({ provider: "custom", secret });

      expect(result).toMatchObject({
        ok: false,
        errorCode: "invalid_configuration",
      });
      expect(testAiProviderConnectionMock).not.toHaveBeenCalled();
      expect(dbMock.state.auditRows).toEqual([
        expect.objectContaining({
          action: "test",
          result: "failure",
          errorCode: "invalid_configuration",
        }),
      ]);
    });

    it("says what is wrong with an unsaved base URL", async () => {
      assertSafeAiBaseUrlMock.mockImplementationOnce(async () => {
        throw new Error("AI provider base URL must use port 443");
      });
      const result = await aiProviderRouter
        .createCaller(createCtx(createDbMock().db))
        .test({
          provider: "custom",
          secret,
          baseUrl: "https://llm.example.com:8443/v1",
        });

      expect(result).toMatchObject({
        ok: false,
        message: "AI provider base URL must use port 443",
      });
      expect(testAiProviderConnectionMock).not.toHaveBeenCalled();
    });

    it("never leaks the secret into results, audits, logs or analytics", async () => {
      const dbMock = createDbMock();
      dbMock.state.credential = await createEncryptedCredential();
      testAiProviderConnectionMock.mockResolvedValueOnce({
        ok: false,
        provider: "openai",
        errorCode: "invalid_credentials",
        message: "The provider rejected this API key.",
      });

      const originalLog = console.log;
      const logLines: unknown[][] = [];
      console.log = (...args: unknown[]) => {
        logLines.push(args);
      };

      let result: unknown;
      try {
        const caller = aiProviderRouter.createCaller(createCtx(dbMock.db));
        result = await caller.test({ id: "credential_1" });
      } finally {
        console.log = originalLog;
      }

      expect(JSON.stringify(result)).not.toContain(secret);
      expect(JSON.stringify(dbMock.state.auditRows)).not.toContain(secret);
      expect(JSON.stringify(logLines)).not.toContain(secret);
      expect(JSON.stringify(captureExceptionMock.mock.calls)).not.toContain(
        secret,
      );
    });
  });
});
