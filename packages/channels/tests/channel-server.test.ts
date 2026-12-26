import { afterEach, describe, expect, it } from "bun:test";
import { encrypt } from "@convoform/common";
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
