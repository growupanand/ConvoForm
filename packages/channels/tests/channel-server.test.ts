import { afterEach, describe, expect, it } from "bun:test";
import { encrypt } from "@convoform/common";
import { deriveSecret } from "@convoform/common";
import type { ChannelServerOperations } from "../src/server/operations";
import { InMemorySessionManager } from "../src/session-manager";

const ENCRYPTION_KEY = "0".repeat(64);

// These modules check their settings when they load. Nothing here uses them.
process.env.DATABASE_URL ??= "postgresql://localhost/test";
process.env.NEXT_PUBLIC_APP_URL ??= "http://localhost:3000";
process.env.ENCRYPTION_KEY ??= ENCRYPTION_KEY;

const { DailyResponseLimitError } = await import(
  "@convoform/api/src/actions/conversation"
);
const { ChannelServer } = await import("../src/server/channel-server");

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

async function startWith(error: Error) {
  const sent: string[] = [];
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    sent.push(String(init?.body));
    return Response.json({ ok: true, result: {} });
  }) as unknown as typeof fetch;

  const botToken = await encrypt("1:fake-token", ENCRYPTION_KEY);
  const server = new ChannelServer({
    sessionManager: new InMemorySessionManager(),
    encryptionKey: ENCRYPTION_KEY,
    operations: {
      getChannelConnection: async () => ({
        id: "connection_1",
        formId: "form_1",
        channelType: "telegram",
        channelConfig: { botToken },
        channelIdentifier: "bot_1",
        enabled: true,
      }),
      createConversation: async () => {
        throw error;
      },
    } as unknown as ChannelServerOperations,
  });

  const response = await server.handleRequest(
    new Request("http://localhost/webhook/telegram/bot_1", {
      method: "POST",
      body: JSON.stringify({
        update_id: 1,
        message: {
          message_id: 1,
          date: 1,
          chat: { id: 5, type: "private" },
          from: { id: 5, is_bot: false, first_name: "A" },
          text: "Hi",
        },
      }),
    }),
  );
  return { status: response.status, sent };
}

const CONTROL_SECRET = "test-control-secret";
const DERIVED_CONTROL_SECRET = await deriveSecret(
  CONTROL_SECRET,
  "channel-control",
);
const SAVED_CONFIG = {
  secretToken: "test-webhook-secret",
  webhookUrl: "https://channels.example.com/webhook/telegram/bot_1",
};

/** Send one setup or teardown request and record everything it touched. */
async function sendControlRequest({
  path,
  authorization,
  controlSecret = CONTROL_SECRET,
}: {
  path: "/setup/telegram" | "/teardown/telegram";
  authorization?: string;
  controlSecret?: string | null;
}) {
  const telegramCalls: { url: string; body: string }[] = [];
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    telegramCalls.push({ url: String(url), body: String(init?.body) });
    return Response.json({ ok: true, result: true });
  }) as unknown as typeof fetch;

  const connection = {
    id: "connection_1",
    formId: "form_1",
    channelType: "telegram",
    channelConfig: {
      ...SAVED_CONFIG,
      botToken: await encrypt("1:fake-token", ENCRYPTION_KEY),
    },
    channelIdentifier: "bot_1",
    enabled: true,
  };
  let lookups = 0;
  const savedConfigs: Record<string, unknown>[] = [];
  const findConnection = async () => {
    lookups += 1;
    return connection;
  };

  const server = new ChannelServer({
    sessionManager: new InMemorySessionManager(),
    encryptionKey: ENCRYPTION_KEY,
    controlSecret: controlSecret ?? undefined,
    operations: {
      getChannelConnection: findConnection,
      getChannelConnectionForTeardown: findConnection,
      updateChannelConnectionConfig: async (
        _identifier: string,
        _type: string,
        config: Record<string, unknown>,
      ) => {
        savedConfigs.push(config);
      },
    } as unknown as ChannelServerOperations,
  });

  const response = await server.handleRequest(
    new Request(`http://localhost${path}`, {
      method: "POST",
      headers: authorization ? { Authorization: authorization } : {},
      body: JSON.stringify({
        channelIdentifier: "bot_1",
        webhookBaseUrl: "https://new.example.com",
      }),
    }),
  );
  return { status: response.status, telegramCalls, lookups, savedConfigs };
}

describe("ChannelServer setup and teardown access", () => {
  const refused = [
    { name: "no credentials", authorization: undefined },
    { name: "a wrong secret", authorization: "Bearer wrong" },
    { name: "the secret without Bearer", authorization: CONTROL_SECRET },
    { name: "the shared secret", authorization: `Bearer ${CONTROL_SECRET}` },
    { name: "an empty secret", authorization: "Bearer " },
  ];

  for (const path of ["/setup/telegram", "/teardown/telegram"] as const) {
    for (const { name, authorization } of refused) {
      it(`refuses ${path} with ${name}`, async () => {
        const result = await sendControlRequest({ path, authorization });

        expect(result).toEqual({
          status: 401,
          telegramCalls: [],
          lookups: 0,
          savedConfigs: [],
        });
      });
    }

    it(`refuses ${path} when the server has no secret`, async () => {
      for (const authorization of [
        undefined,
        "Bearer ",
        "Bearer undefined",
        `Bearer ${DERIVED_CONTROL_SECRET}`,
      ]) {
        const result = await sendControlRequest({
          path,
          authorization,
          controlSecret: null,
        });

        expect(result.status).toBe(401);
        expect(result.lookups).toBe(0);
        expect(result.telegramCalls).toEqual([]);
      }
    });
  }

  it("registers the webhook for the web app", async () => {
    const result = await sendControlRequest({
      path: "/setup/telegram",
      authorization: `Bearer ${DERIVED_CONTROL_SECRET}`,
    });
    const webhookUrl = "https://new.example.com/webhook/telegram/bot_1";

    expect(result.status).toBe(200);
    expect(result.telegramCalls).toHaveLength(1);
    expect(result.telegramCalls[0]?.url).toEndWith("/setWebhook");
    expect(JSON.parse(result.telegramCalls[0]?.body ?? "")).toEqual({
      url: webhookUrl,
      secret_token: SAVED_CONFIG.secretToken,
    });
    expect(result.savedConfigs).toHaveLength(1);
    expect(result.savedConfigs[0]?.webhookUrl).toBe(webhookUrl);
  });

  it("removes the webhook for the web app", async () => {
    const result = await sendControlRequest({
      path: "/teardown/telegram",
      authorization: `Bearer ${DERIVED_CONTROL_SECRET}`,
    });

    expect(result.status).toBe(200);
    expect(result.telegramCalls).toHaveLength(1);
    expect(result.telegramCalls[0]?.url).toEndWith("/deleteWebhook");
  });
});

describe("ChannelServer", () => {
  it("tells the respondent when the form reached its daily limit", async () => {
    const { status, sent } = await startWith(new DailyResponseLimitError());

    expect(status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain("reached its limit for today");
  });

  it("does not send other errors to the respondent", async () => {
    const { status, sent } = await startWith(new Error("secret detail"));

    expect(status).toBe(200);
    expect(sent).toEqual([]);
  });
});
