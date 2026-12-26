import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";
import { runWithFallback } from "@convoform/ai/src/byok/withFallback";
import { CoreService } from "@convoform/ai/src/services/coreService";
import { analytics } from "@convoform/analytics";
import { encryptAiCredentialSecret } from "@convoform/common";
import {
  aiFallbackUsage,
  aiProviderCredential,
} from "@convoform/db/src/schema";
import { DEFAULT_FORM_LABEL_SETTINGS } from "@convoform/db/src/schema/forms/labelSettings";
import { generateObject } from "ai";
import { z } from "zod/v4";
import { getTrustedConversationForRespondent } from "../src/actions/conversation/getTrustedConversationForRespondent";
import {
  getOneFormWithOrganizationAi,
  getPublishedFormWithOrganizationAi,
} from "../src/actions/form";
import {
  createOrganizationAiSession,
  findFormWithByokSession,
  findFormWithOrganizationAi,
  getOrganizationAi,
} from "../src/lib/aiCredentials/organizationAi";

const MASTER_KEY = Buffer.alloc(32, 7).toString("base64");
const SECRET = "sk-fake-organization-secret-987654321";
const originalEnv = { ...process.env };
const originalFetch = globalThis.fetch;
const originalCreateTracedModel = analytics.createTracedModel;

/** The Authorization header of every AI call. */
let aiCalls: string[] = [];
let isOrgKeyRejected = false;

beforeEach(() => {
  aiCalls = [];
  isOrgKeyRejected = false;
  process.env.AI_CREDENTIALS_MASTER_KEY = MASTER_KEY;
  process.env.AI_CREDENTIALS_MASTER_KEY_VERSION = "1";
  process.env.E2E_MOCK_LLM = "";
  // Other test files mock `analytics` without this method.
  analytics.createTracedModel = (model) => model;
  process.env.BYOK_FALLBACK_DAILY_LIMIT = "";
  process.env.BYOK_FAILURE_LIMIT = "";

  globalThis.fetch = mock(async (input, init) => {
    const authorization =
      new Headers(init?.headers).get("authorization") ?? "none";
    aiCalls.push(authorization);
    if (authorization.includes(SECRET) && isOrgKeyRejected) {
      return Response.json({ error: { message: "bad key" } }, { status: 401 });
    }

    const { stream } = JSON.parse(String(init?.body));
    const content = stream
      ? "What is your city?"
      : '{"answer":"Priya","confidence":0.9,"reasoning":"Given","isValid":true}';

    // The default can be an OpenAI model, which uses the Responses API.
    if (String(input).endsWith("/responses")) {
      return openAiResponse(content, stream);
    }

    const body = {
      id: "1",
      created: 1,
      model: "m",
      choices: [
        {
          index: 0,
          [stream ? "delta" : "message"]: { role: "assistant", content },
          finish_reason: "stop",
        },
      ],
    };
    return stream
      ? new Response(`data: ${JSON.stringify(body)}\n\ndata: [DONE]\n\n`, {
          headers: { "content-type": "text/event-stream" },
        })
      : Response.json(body);
  }) as unknown as typeof fetch;
});

afterEach(() => {
  process.env = { ...originalEnv };
  globalThis.fetch = originalFetch;
  analytics.createTracedModel = originalCreateTracedModel;
});

function openAiResponse(text: string, isStream: boolean) {
  const usage = { input_tokens: 1, output_tokens: 1 };
  if (!isStream) {
    return Response.json({
      id: "1",
      created_at: 1,
      model: "m",
      output: [
        {
          type: "message",
          role: "assistant",
          id: "1",
          content: [{ type: "output_text", text, annotations: [] }],
        },
      ],
      usage,
    });
  }

  const events = [
    {
      type: "response.output_item.added",
      output_index: 0,
      item: { type: "message", id: "1" },
    },
    { type: "response.output_text.delta", item_id: "1", delta: text },
    { type: "response.completed", response: { usage } },
  ];
  return new Response(
    events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""),
    { headers: { "content-type": "text/event-stream" } },
  );
}

async function createCredential(overrides: Record<string, unknown> = {}) {
  const ciphertext = await encryptAiCredentialSecret({
    secret: SECRET,
    organizationId: "org_db",
    provider: "openai",
    masterKey: MASTER_KEY,
    keyVersion: 1,
  });
  return {
    id: "credential_1",
    organizationId: "org_db",
    provider: "openai" as const,
    baseUrl: null,
    accountId: null,
    consecutiveFailures: 0,
    ...ciphertext,
    ...overrides,
  };
}

const settings = {
  chatCredentialId: "credential_1",
  chatModel: "org-model",
  decisionsCredentialId: null,
  decisionsModel: null,
  backgroundCredentialId: "credential_1",
  backgroundModel: "org-model",
};

const date = new Date("2026-01-01T00:00:00.000Z");
const field = (id: string, fieldName: string) => ({
  id,
  fieldName,
  fieldDescription: `Your ${fieldName}`,
  fieldConfiguration: { inputType: "text" as const, inputConfiguration: {} },
});

const formRow = {
  id: "form_db",
  createdAt: date,
  updatedAt: date,
  name: "Contact form",
  overview: "Tell us about yourself",
  welcomeScreenTitle: "Welcome",
  welcomeScreenMessage: "Fill this in",
  welcomeScreenCTALabel: "Start",
  isPublished: true,
  publishedAt: date,
  userId: "owner_user",
  organizationId: "org_db",
  isAIGenerated: false,
  showOrganizationName: false,
  organizationName: null,
  showOrganizationLogo: false,
  organizationLogoUrl: null,
  showCustomEndScreenMessage: false,
  customEndScreenMessage: null,
  formFieldsOrders: ["name", "city"],
  endScreenCTAUrl: null,
  endScreenCTALabel: null,
  googleFormId: null,
  answerCheckProvider: "none" as const,
  labelSettings: DEFAULT_FORM_LABEL_SETTINGS,
  formFields: [field("name", "Name"), field("city", "City")].map((item) => ({
    ...item,
    createdAt: date,
    updatedAt: date,
    formId: "form_db",
  })),
};

const conversationRow = {
  id: "conv_1",
  createdAt: date,
  updatedAt: date,
  name: "New Conversation",
  transcript: [{ role: "assistant", content: "What is your name?" }],
  formFieldResponses: [field("name", "Name"), field("city", "City")].map(
    (item) => ({ ...item, fieldValue: null }),
  ),
  formOverview: "Tell us about yourself",
  formId: "form_db",
  organizationId: "org_db",
  finishedAt: null,
  isInProgress: true,
  metaData: {},
  currentFieldId: "name",
  formVersionId: null,
  channelType: null,
  channelSenderId: null,
};

/** Records every database call, whichever table or method it uses. */
function createDb({
  credentials = [],
  storedSettings = null,
  reserved = [{ id: "usage_1" }],
  joinError,
}: {
  credentials?: unknown[];
  storedSettings?: typeof settings | null;
  reserved?: unknown[];
  joinError?: Error;
} = {}) {
  const queries: string[] = [];
  const writes: Array<{ table: unknown; values: any; conflict?: any }> = [];
  const read =
    (name: string, run: (options: any) => unknown) => async (options: any) => {
      queries.push(name);
      return run(options);
    };

  const db = {
    query: {
      form: {
        findFirst: read("form", (options) => {
          const isJoined = "aiProviderCredentials" in (options.with ?? {});
          if (isJoined && joinError) throw joinError;
          return {
            ...formRow,
            ...(isJoined
              ? {
                  aiProviderCredentials: credentials,
                  organizationAiSettings: storedSettings,
                }
              : {}),
          };
        }),
      },
      conversation: { findFirst: read("conversation", () => conversationRow) },
      formVersion: { findFirst: read("formVersion", () => undefined) },
      formDesign: { findMany: read("formDesign", () => []) },
      aiProviderCredential: {
        findMany: read("credentials", () => credentials),
      },
      organizationAiSettings: {
        findFirst: read("settings", () => {
          if (joinError) throw joinError;
          return storedSettings ?? undefined;
        }),
      },
    },
    insert: (table: unknown) => ({
      values: (values: unknown) => ({
        onConflictDoUpdate: (conflict: unknown) => ({
          returning: async () => {
            queries.push("insert");
            writes.push({ table, values, conflict });
            return reserved;
          },
        }),
      }),
    }),
    update: (table: unknown) => ({
      set: (values: unknown) => ({
        where: async () => {
          queries.push("update");
          writes.push({ table, values });
        },
      }),
    }),
  } as any;

  return { db, queries, writes };
}

/** One respondent reply, loaded and answered like the web route does it. */
async function replyToForm(
  { db }: ReturnType<typeof createDb>,
  organizationId?: string,
) {
  const { conversation, currentFieldId, organizationAi } =
    await getTrustedConversationForRespondent(
      { conversationId: "conv_1", formId: "form_db", organizationId } as never,
      { db },
    );
  const loaded = JSON.stringify(conversation);
  const snapshots: string[] = [];
  const service = new CoreService({
    conversation,
    byok: createOrganizationAiSession(organizationAi, { db }),
    onUpdateConversation: async (updated) => {
      snapshots.push(JSON.stringify(updated));
    },
  });
  const chunks: string[] = [];
  for await (const chunk of await service.process(
    "I am Priya",
    currentFieldId,
  )) {
    chunks.push(JSON.stringify(chunk));
  }

  return { organizationAi, sent: [loaded, ...snapshots, ...chunks].join("\n") };
}

describe("loading an organization's AI keys", () => {
  it("answers a respondent on the own key without an extra query", async () => {
    const plain = createDb();
    await replyToForm(plain);
    expect(aiCalls.some((call) => call.includes(SECRET))).toBe(false);

    aiCalls = [];
    const credential = await createCredential();
    const own = createDb({
      credentials: [credential],
      storedSettings: settings,
    });
    const { sent } = await replyToForm(own);

    expect(aiCalls).toEqual([`Bearer ${SECRET}`, `Bearer ${SECRET}`]);
    expect(own.queries).toEqual(plain.queries);

    // Nothing about the key may reach the conversation or the stream.
    for (const value of [
      SECRET,
      "org-model",
      "credential_1",
      "aiProviderCredentials",
      "organizationAiSettings",
      credential.encryptedSecret,
      credential.wrappedDataKey,
    ]) {
      expect(sent).not.toContain(value);
    }
  });

  it("reads the keys with the form for channels and previews", async () => {
    for (const load of [
      getPublishedFormWithOrganizationAi,
      getOneFormWithOrganizationAi,
    ]) {
      const plain = createDb();
      await load("form_db", { db: plain.db });
      const own = createDb({
        credentials: [await createCredential()],
        storedSettings: settings,
      });
      const loaded = await load("form_db", { db: own.db });

      expect(own.queries).toEqual(plain.queries);
      expect(loaded?.organizationAi?.organizationId).toBe("org_db");
      expect(loaded?.form).not.toHaveProperty("aiProviderCredentials");
      expect(loaded?.form).not.toHaveProperty("organizationAiSettings");
    }
  });

  it("reuses the request's session for labels and insights", async () => {
    const { db } = createDb({
      credentials: [await createCredential()],
      storedSettings: settings,
    });
    const findForm = mock((relations: object) =>
      db.query.form.findFirst({ with: relations }),
    ) as any;

    const joined = await findFormWithByokSession(undefined, findForm, { db });
    expect(joined.byok).not.toBeNull();

    for (const byok of [joined.byok, null]) {
      const reused = await findFormWithByokSession(byok, findForm, { db });
      expect(reused.byok).toBe(byok);
      expect(findForm.mock.lastCall[0]).toEqual({});
    }
    expect(findForm).toHaveBeenCalledTimes(3);
  });

  it("ignores an organization sent by the client", async () => {
    const { organizationAi } = await replyToForm(
      createDb({
        credentials: [await createCredential()],
        storedSettings: settings,
      }),
      "org_attacker",
    );
    expect(organizationAi?.organizationId).toBe("org_db");
  });

  it("never uses a key that belongs to another organization", async () => {
    await replyToForm(
      createDb({
        credentials: [await createCredential({ organizationId: "org_other" })],
        storedSettings: settings,
      }),
    );
    expect(aiCalls.some((call) => call.includes(SECRET))).toBe(false);
  });

  it("continues on the default when the keys cannot be read", async () => {
    const dbMock = createDb({ joinError: new Error("relation missing") });
    const loaded = await findFormWithOrganizationAi<any>((relations) =>
      dbMock.db.query.form.findFirst({ with: relations }),
    );
    expect(loaded).toMatchObject({
      form: { id: "form_db" },
      organizationAi: null,
    });
    expect(await getOrganizationAi("org_db", { db: dbMock.db })).toBeNull();
  });

  it("continues on the default when the stored key is corrupt", async () => {
    const dbMock = createDb({
      credentials: [await createCredential({ encryptedSecret: "corrupt" })],
      storedSettings: settings,
    });
    await replyToForm(dbMock);

    expect(aiCalls).toHaveLength(2);
    expect(aiCalls.some((call) => call.includes(SECRET))).toBe(false);
    const failures = dbMock.writes.filter(
      ({ table }) => table === aiProviderCredential,
    );
    expect(failures).toHaveLength(1);
    expect(failures[0]?.values).toMatchObject({
      lastFailureCode: "decryption_failed",
      consecutiveFailures: expect.anything(),
      status: expect.anything(),
    });
  });
});

describe("the capped fallback", () => {
  async function callWithRejectedKey(dbMock: ReturnType<typeof createDb>) {
    isOrgKeyRejected = true;
    const organizationAi = await getOrganizationAi("org_db", { db: dbMock.db });
    return runWithFallback(
      {
        useCase: "background",
        byok: createOrganizationAiSession(organizationAi, { db: dbMock.db }),
      },
      ({ model }, limits) =>
        generateObject({
          model,
          schema: z.object({ answer: z.string() }),
          prompt: "Summarize",
          ...limits,
        }),
    );
  }

  it("counts the call for today before it uses ConvoForm's key", async () => {
    const dbMock = createDb({
      credentials: [await createCredential()],
      storedSettings: settings,
    });
    await callWithRejectedKey(dbMock);

    expect(aiCalls).toHaveLength(2);
    expect(aiCalls[1]).not.toContain(SECRET);
    const usage = dbMock.writes.find(({ table }) => table === aiFallbackUsage);
    expect(usage?.values).toEqual({
      organizationId: "org_db",
      day: new Date().toISOString().slice(0, 10),
      callCount: 1,
    });
    expect(usage?.conflict.setWhere).toBeDefined();
  });

  it("does not use ConvoForm's key over the cap, or when it is 0", async () => {
    const credentials = [await createCredential()];
    await expect(
      callWithRejectedKey(
        createDb({ credentials, storedSettings: settings, reserved: [] }),
      ),
    ).rejects.toThrow();

    process.env.BYOK_FALLBACK_DAILY_LIMIT = "0";
    const dbMock = createDb({ credentials, storedSettings: settings });
    await expect(callWithRejectedKey(dbMock)).rejects.toThrow();

    expect(aiCalls).toEqual([`Bearer ${SECRET}`, `Bearer ${SECRET}`]);
    expect(dbMock.queries).not.toContain("insert");
  });
});
