import { afterEach, describe, expect, it, mock } from "bun:test";
import { type RealtimeGrant, createRealtimeToken } from "@convoform/common";

mock.module("cloudflare:workers", () => ({
  DurableObject: class {
    constructor(
      readonly ctx: unknown,
      readonly env: unknown,
    ) {}
  },
  WorkflowEntrypoint: class {},
}));

const { RealtimeHub } = await import("../src/realtimeHub");
const { default: worker } = await import("../src/worker");

const secret = "realtime-test-secret";
const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function createSocket() {
  let attachment: unknown = null;
  return {
    readyState: WebSocket.OPEN,
    sent: [] as string[],
    close: mock(),
    send(payload: string) {
      this.sent.push(payload);
    },
    serializeAttachment: (value: unknown) => {
      attachment = structuredClone(value);
    },
    deserializeAttachment: () => attachment,
  };
}

function createHub(sockets: ReturnType<typeof createSocket>[]) {
  const apiCalls: string[] = [];
  globalThis.fetch = mock(async (_url: unknown, init?: RequestInit) => {
    apiCalls.push(JSON.parse(String(init?.body)).eventName);
    return Response.json({ success: true });
  }) as never;

  const hub = new RealtimeHub(
    { getWebSockets: () => sockets, waitUntil: () => undefined } as never,
    {
      INTERNAL_EMAIL_API_SECRET: secret,
      NEXT_PUBLIC_APP_URL: "https://app.test",
    } as never,
  );
  const send = (
    socket: ReturnType<typeof createSocket>,
    type: string,
    data: object,
  ) => hub.webSocketMessage(socket as never, JSON.stringify({ type, data }));

  return { hub, send, apiCalls };
}

const token = (grant: RealtimeGrant, signingSecret = secret) =>
  createRealtimeToken(grant, signingSecret);

const respondent = {
  role: "respondent",
  formId: "form_1",
  conversationId: "conv_1",
} as const;

describe("RealtimeHub", () => {
  it("delivers events only to sockets that proved access", async () => {
    const [viewer, stranger, otherForm, author] = [
      createSocket(),
      createSocket(),
      createSocket(),
      createSocket(),
    ];
    const { send, apiCalls } = createHub([viewer, stranger, otherForm, author]);

    await send(viewer, "join-room", {
      token: await token({ role: "formViewer", formId: "form_1" }),
    });
    await send(stranger, "join-room", { formId: "form_1" });
    await send(stranger, "join-room-form", { formId: "form_1" });
    await send(stranger, "join-room", {
      token: await token({ role: "formViewer", formId: "form_1" }, "wrong"),
    });
    await send(otherForm, "join-room", {
      // The id in the message is ignored, only the token counts.
      formId: "form_1",
      token: await token({ role: "formViewer", formId: "form_2" }),
    });
    await send(author, "conversation:started", {
      token: await token(respondent),
    });

    expect(viewer.sent).toEqual(['{"type":"conversation:started"}']);
    expect(stranger.sent).toEqual([]);
    expect(otherForm.sent).toEqual([]);
    expect(author.sent).toEqual([]);
    expect(apiCalls).toEqual(["conversation:started"]);
  });

  it("ignores conversation events without a respondent token", async () => {
    const socket = createSocket();
    const { send, apiCalls } = createHub([socket]);

    for (const type of ["conversation:started", "conversation:stopped"]) {
      await send(socket, type, { formId: "form_1", conversationId: "conv_1" });
      await send(socket, type, {
        token: await token({ role: "formViewer", formId: "form_1" }),
      });
    }

    expect(apiCalls).toEqual([]);
  });

  it("reports a stop once, even when the page closes afterwards", async () => {
    const socket = createSocket();
    const { hub, send, apiCalls } = createHub([socket]);
    const data = { token: await token(respondent) };

    await send(socket, "conversation:started", data);
    await send(socket, "conversation:stopped", data);
    await hub.webSocketClose(socket as never, 1000, "", true);

    expect(apiCalls).toEqual(["conversation:started", "conversation:stopped"]);
  });

  it("closes a socket that sends too many messages", async () => {
    const socket = createSocket();
    const { send } = createHub([socket]);

    for (let index = 0; index < 30; index++) await send(socket, "noise", {});
    expect(socket.close).not.toHaveBeenCalled();

    await send(socket, "noise", {});
    expect(socket.close).toHaveBeenCalledWith(1008, "Too many messages");
  });
});

describe("worker", () => {
  it("rejects connections from other websites", async () => {
    const accepted = new Response("connected");
    const env = {
      ALLOWED_ORIGINS: "https://app.test",
      REALTIME: {
        idFromName: () => "id",
        get: () => ({ fetch: async () => accepted }),
      },
    } as never;
    const connect = (origin: string) =>
      worker.fetch(
        new Request("https://realtime.test", {
          headers: { Upgrade: "websocket", Origin: origin },
        }),
        env,
      );

    expect((await connect("https://evil.test")).status).toBe(403);
    expect(await connect("https://app.test")).toBe(accepted);
  });
});
