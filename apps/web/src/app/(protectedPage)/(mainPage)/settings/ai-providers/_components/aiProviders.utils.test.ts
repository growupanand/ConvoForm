import { describe, expect, it } from "bun:test";

import {
  type AiProviderList,
  type ConnectionValues,
  type SavedCredential,
  getConnectionProblem,
  getFailureNotice,
  getLimitsNote,
  getRemoveWarning,
  getSelectableCredentials,
  toConnectionInput,
} from "./aiProviders.utils";

const now = new Date("2026-12-20T10:00:00.000Z");

function createCredential(
  overrides: Partial<SavedCredential> = {},
): SavedCredential {
  return {
    id: "key_1",
    provider: "openai",
    label: "Main key",
    baseUrl: null,
    last4: "abcd",
    status: "active",
    lastTestedAt: now,
    lastTestResult: "success",
    lastFailureCode: null,
    lastFailureAt: null,
    createdBy: "user_1",
    createdByName: "Asha",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function createList(
  credentials: SavedCredential[],
  choices: Partial<AiProviderList["settings"]> = {},
  recentFallbackCount = 0,
): AiProviderList {
  const none = { credentialId: null, model: null };
  return {
    credentials,
    settings: { chat: none, decisions: none, background: none, ...choices },
    recentFallbackCount,
  };
}

const ownKey = { credentialId: "key_1", model: "gpt-6-luna" };

const custom: ConnectionValues = {
  provider: "custom",
  label: "Gateway",
  secret: "fake-key-123456",
  accountId: "",
  baseUrl: "https://api.example.com/v1",
  model: "my-model",
};

describe("getConnectionProblem", () => {
  it("accepts a complete custom connection", () => {
    expect(getConnectionProblem(custom)).toBeNull();
    expect(
      getConnectionProblem({
        ...custom,
        baseUrl: "https://api.example.com:443/v1",
      }),
    ).toBeNull();
  });

  it("explains a base URL that cannot be used", () => {
    const problemFor = (baseUrl: string) =>
      getConnectionProblem({ ...custom, baseUrl });

    expect(problemFor("http://api.example.com/v1")).toContain("https://");
    expect(problemFor("https://api.example.com:8443/v1")).toContain(
      "standard port (443)",
    );
    expect(problemFor("api.example.com")).toContain("not a full web address");
    expect(problemFor("")).toBe("Enter the base URL.");
  });

  it("asks for what the provider needs", () => {
    expect(getConnectionProblem({ ...custom, secret: "" })).toContain(
      "API key",
    );
    expect(getConnectionProblem({ ...custom, model: " " })).toContain("model");
    expect(
      getConnectionProblem({ ...custom, provider: "cloudflare" }),
    ).toContain("account ID");
    expect(
      getConnectionProblem({ ...custom, provider: "openai", model: "" }),
    ).toBeNull();
  });
});

describe("replacing a Cloudflare key", () => {
  const cloudflare: ConnectionValues = {
    ...custom,
    provider: "cloudflare",
    baseUrl: "",
    model: "",
  };

  it("keeps the saved account ID when the field is empty", () => {
    const values = { ...cloudflare, accountId: " " };

    expect(getConnectionProblem(values, { isReplacing: true })).toBeNull();
    expect(toConnectionInput(values)).toEqual({ secret: values.secret });
    // A new connection has no saved account ID.
    expect(getConnectionProblem(values)).toContain("account ID");
  });

  it("checks and sends an account ID that was typed", () => {
    const accountId = "0123456789abcdef".repeat(2);

    expect(
      getConnectionProblem(
        { ...cloudflare, accountId: "my-account" },
        { isReplacing: true },
      ),
    ).toContain("32 characters");
    expect(
      getConnectionProblem({ ...cloudflare, accountId }, { isReplacing: true }),
    ).toBeNull();
    expect(toConnectionInput({ ...cloudflare, accountId })).toEqual({
      secret: cloudflare.secret,
      accountId,
    });
  });
});

describe("toConnectionInput", () => {
  it("sends only the fields the provider takes", () => {
    const values = { ...custom, accountId: "a".repeat(32) };

    expect(toConnectionInput({ ...values, provider: "openai" })).toEqual({
      secret: values.secret,
    });
    expect(toConnectionInput({ ...values, provider: "cloudflare" })).toEqual({
      secret: values.secret,
      accountId: values.accountId,
    });
    expect(toConnectionInput(values)).toEqual({
      secret: values.secret,
      baseUrl: values.baseUrl,
    });
  });
});

describe("getSelectableCredentials", () => {
  it("offers a Cloudflare key only for Decisions", () => {
    const keys = [createCredential({ provider: "cloudflare" })];

    expect(getSelectableCredentials(keys, "decisions", null)).toHaveLength(1);
    expect(getSelectableCredentials(keys, "chat", null)).toHaveLength(0);
    expect(getSelectableCredentials(keys, "background", null)).toHaveLength(0);
  });

  it("offers no key that is not working, but keeps the saved choice", () => {
    const keys = [
      createCredential({ status: "failing" }),
      createCredential({ id: "key_2", status: "untested" }),
    ];

    expect(getSelectableCredentials(keys, "chat", null)).toHaveLength(0);
    expect(
      getSelectableCredentials(keys, "chat", "key_1").map(({ id }) => id),
    ).toEqual(["key_1"]);
  });
});

describe("getRemoveWarning", () => {
  it("warns about the limits when Chat or Background uses the key", () => {
    const { settings } = createList([], { chat: ownKey, background: ownKey });
    const warning = getRemoveWarning(createCredential(), settings);

    expect(warning).toContain("Chat and Background will go back");
    expect(warning).toContain("500 responses");
    expect(warning).toContain("creating forms with AI");
  });

  it("does not mention limits for Decisions or an unused key", () => {
    const { settings } = createList([], { decisions: ownKey });

    expect(getRemoveWarning(createCredential(), settings)).not.toContain("500");
    expect(
      getRemoveWarning(createCredential({ id: "key_2" }), settings),
    ).toContain("Nothing uses it");
  });
});

describe("getLimitsNote", () => {
  it("names what still runs on ConvoForm's model", () => {
    const key = createCredential();

    expect(getLimitsNote(createList([]))).toContain(
      "Chat and Background still run on",
    );
    expect(getLimitsNote(createList([key], { chat: ownKey }))).toContain(
      "Background still runs on",
    );
    expect(
      getLimitsNote(
        createList([createCredential({ status: "failing" })], {
          chat: ownKey,
          background: ownKey,
        }),
      ),
    ).toContain("Chat and Background still run on");
  });

  it("says that only the storage limits are left on an own key", () => {
    const note = getLimitsNote(
      createList([createCredential()], { chat: ownKey, background: ownKey }),
    );

    expect(note).toContain("no response limits");
    expect(note).toContain("storage limits still apply");
    expect(note).not.toContain("500");
  });
});

describe("getFailureNotice", () => {
  const failed = {
    lastFailureAt: now,
    lastFailureCode: "rate_limited",
  } as const;

  it("stays quiet when nothing failed recently", () => {
    const time = now.getTime();
    const day = 24 * 60 * 60 * 1_000;

    expect(
      getFailureNotice(createList([createCredential()], {}, 3), time),
    ).toBeNull();
    expect(
      getFailureNotice(createList([createCredential(failed)], {}, 0), time),
    ).toBeNull();
    expect(
      getFailureNotice(
        createList([createCredential(failed)], {}, 3),
        time + 3 * day,
      ),
    ).toBeNull();
  });

  it("says how often the default model stepped in", () => {
    const notice = getFailureNotice(
      createList([createCredential(failed)], { chat: ownKey }, 12),
      now.getTime(),
    );

    expect(notice?.title).toBe("Your OpenAI key failed recently");
    expect(notice?.description).toContain(
      "used 12 times since the start of yesterday (UTC)",
    );
    expect(notice?.description).toContain("limit was reached");
  });

  it("says which work runs on the default while a key is broken", () => {
    const notice = getFailureNotice(
      createList(
        [
          createCredential({
            status: "failing",
            lastFailureAt: new Date(now.getTime() + 1),
            lastFailureCode: "auth_error",
          }),
        ],
        { chat: ownKey },
      ),
    );

    expect(notice?.title).toBe("Your OpenAI key is not working");
    expect(notice?.description).toContain("rejected the key");
    expect(notice?.description).toContain("used for Chat until");
  });

  it("names every broken key that is in use", () => {
    const notice = getFailureNotice(
      createList(
        [
          createCredential({
            label: "Agency account",
            status: "failing",
            lastTestResult: "auth_error",
          }),
          createCredential({
            id: "key_2",
            provider: "groq",
            label: "Groq",
            status: "failing",
            lastTestResult: "rate_limited",
          }),
          createCredential({
            id: "key_3",
            label: "Old key",
            status: "failing",
          }),
        ],
        {
          chat: ownKey,
          decisions: { credentialId: "key_2", model: "openai/gpt-oss-120b" },
          background: ownKey,
        },
      ),
    );

    expect(notice?.title).toBe("2 of your keys are not working");
    expect(notice?.description).toBe(
      "Agency account (Chat and Background): The provider rejected the key. " +
        "Groq (Decisions): The provider's limit was reached. Check your plan and credit there. " +
        "ConvoForm's default model is used for Chat, Decisions and Background until these keys are tested or replaced.",
    );
  });
});
