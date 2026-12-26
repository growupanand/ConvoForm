import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  DEFAULT_AI_DAILY_CONVERSATION_LIMIT,
  getDailyConversationLimit,
} from "@convoform/ai/src/byok/config";
import { DAILY_RESPONSE_LIMIT_MESSAGE } from "@convoform/common";
import {
  DailyResponseLimitError,
  assertCanStartConversation,
} from "../src/actions/conversation/conversationStartLimits";
import { getConversationErrorType } from "../src/actions/conversation/respondentEvents";
import {
  createOrganizationAiSession,
  isOrgUsingByok,
} from "../src/lib/aiCredentials/organizationAi";

type OrganizationAi = NonNullable<
  Parameters<typeof createOrganizationAiSession>[0]
>;

const ORG = "org_1";
const form = { id: "form_1", organizationId: ORG };
const originalEnv = { ...process.env };

beforeEach(() => {
  process.env = { ...originalEnv, NODE_ENV: "test" };
  process.env.AI_DAILY_CONVERSATION_LIMIT = "2";
});

afterEach(() => {
  process.env = { ...originalEnv };
});

/** Keeps one counter per organization, like the unique row per day. */
function createDb({
  responses = 0,
  isCounterBroken = false,
}: { responses?: number; isCounterBroken?: boolean } = {}) {
  const started = new Map<string, number>();
  const query = {
    from: () => query,
    innerJoin: () => query,
    where: async () => [{ value: responses }],
  };
  const db = {
    select: () => query,
    insert: () => ({
      values: ({ organizationId }: { organizationId: string }) => ({
        onConflictDoUpdate: () => ({
          returning: async () => {
            if (isCounterBroken) throw new Error("no table");
            const count = started.get(organizationId) ?? 0;
            if (count >= getDailyConversationLimit()) return [];
            started.set(organizationId, count + 1);
            return [{ id: "usage_1" }];
          },
        }),
      }),
    }),
  };
  return { db: db as never, started };
}

function createSession(
  settings: Partial<OrganizationAi["settings"]> = {},
  credentials = [{ id: "key_1", provider: "openai" }],
) {
  return createOrganizationAiSession(
    {
      organizationId: ORG,
      // Only active keys are loaded, so a missing key also covers a disabled,
      // failing or deleted one.
      credentials: credentials.map((credential) => ({
        organizationId: ORG,
        consecutiveFailures: 0,
        ...credential,
      })) as OrganizationAi["credentials"],
      settings: {
        chatCredentialId: "key_1",
        chatModel: "gpt-6-luna",
        decisionsCredentialId: null,
        decisionsModel: null,
        backgroundCredentialId: "key_1",
        backgroundModel: "gpt-6-luna",
        ...settings,
      },
    },
    { db: {} as never },
  );
}

describe("isOrgUsingByok", () => {
  it("needs Chat and Background on an active own key", () => {
    expect(isOrgUsingByok(createSession())).toBe(true);
    expect(isOrgUsingByok(null)).toBe(false);
    expect(
      isOrgUsingByok(
        createSession({ backgroundCredentialId: null, backgroundModel: null }),
      ),
    ).toBe(false);
    expect(
      isOrgUsingByok(
        createSession({ chatCredentialId: null, chatModel: null }),
      ),
    ).toBe(false);
  });

  it("is false when a chosen key is no longer active", () => {
    expect(isOrgUsingByok(createSession({}, []))).toBe(false);
    expect(
      isOrgUsingByok(createSession({ backgroundCredentialId: "key_failing" })),
    ).toBe(false);
  });
});

describe("assertCanStartConversation", () => {
  it("blocks an organization over 500 responses, unless it uses its own key", async () => {
    const { db, started } = createDb({ responses: 501 });

    await expect(
      assertCanStartConversation({ form, byok: null }, { db }),
    ).rejects.toThrow("Maximum 500 responses allowed");
    await expect(
      assertCanStartConversation(
        {
          form,
          byok: createSession({
            backgroundCredentialId: null,
            backgroundModel: null,
          }),
        },
        { db },
      ),
    ).rejects.toThrow("Maximum 500 responses allowed");
    // A refused start does not use up the daily allowance.
    expect(started.size).toBe(0);

    await assertCanStartConversation({ form, byok: createSession() }, { db });
  });

  it("allows the daily number of starts and then blocks only that organization", async () => {
    const { db } = createDb();
    const start = (organizationId: string) =>
      assertCanStartConversation(
        { form: { ...form, organizationId }, byok: null },
        { db },
      );

    await start(ORG);
    await start(ORG);
    const error = await start(ORG).catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(DailyResponseLimitError);
    expect((error as Error).message).toBe(DAILY_RESPONSE_LIMIT_MESSAGE);
    expect(getConversationErrorType(error)).toBe("daily_limit_reached");
    await start("org_2");
  });

  it("never counts an organization on its own key, or the demo form", async () => {
    process.env.AI_DAILY_CONVERSATION_LIMIT = "0";
    const { db, started } = createDb();

    await assertCanStartConversation({ form, byok: createSession() }, { db });
    await assertCanStartConversation(
      { form: { ...form, id: "demo" }, byok: null },
      { db },
    );
    expect(started.size).toBe(0);
    await expect(
      assertCanStartConversation({ form, byok: null }, { db }),
    ).rejects.toBeInstanceOf(DailyResponseLimitError);
  });

  it("does not limit starts at -1, or when the counter can't be read", async () => {
    await assertCanStartConversation(
      { form, byok: null },
      { db: createDb({ isCounterBroken: true }).db },
    );

    process.env.AI_DAILY_CONVERSATION_LIMIT = "-1";
    const { db, started } = createDb();
    await assertCanStartConversation({ form, byok: null }, { db });
    expect(started.size).toBe(0);
  });
});

describe("getDailyConversationLimit", () => {
  it("uses the default for a missing or invalid value", () => {
    for (const value of ["", "abc", "-2", "1.5"]) {
      process.env.AI_DAILY_CONVERSATION_LIMIT = value;
      expect(getDailyConversationLimit()).toBe(
        DEFAULT_AI_DAILY_CONVERSATION_LIMIT,
      );
    }
  });
});
