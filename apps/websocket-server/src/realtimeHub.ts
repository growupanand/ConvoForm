import { DurableObject } from "cloudflare:workers";
import { verifyRealtimeToken } from "@convoform/common";
import { conversationStarted, conversationStopped } from "./controller";
import {
  getConversationRoom,
  getFormRoom,
  isValidId,
} from "./utils/socket.utils";

type SocketState = {
  activeConversationId: string | null;
  activeFormId: string | null;
  rooms: string[];
  /** Messages received since `windowStartedAt`. */
  messageCount: number;
  windowStartedAt: number;
};

const MAX_MESSAGE_LENGTH = 4_096;
const MAX_MESSAGES_PER_WINDOW = 30;
const MESSAGE_WINDOW_MS = 10_000;
/** The state must stay small enough for a socket attachment. */
const MAX_ROOMS = 20;
const MAX_SOCKETS_PER_IP = 100;

type ConversationIds = { conversationId: string; formId: string };

type ClientMessage = {
  type: string;
  data: Record<string, unknown>;
};

function emptyState(): SocketState {
  return {
    activeConversationId: null,
    activeFormId: null,
    rooms: [],
    messageCount: 0,
    windowStartedAt: 0,
  };
}

function isSocketState(value: unknown): value is SocketState {
  if (!value || typeof value !== "object") return false;
  const state = value as SocketState;
  return (
    (typeof state.activeConversationId === "string" ||
      state.activeConversationId === null) &&
    (typeof state.activeFormId === "string" || state.activeFormId === null) &&
    Array.isArray(state.rooms) &&
    state.rooms.every((room) => typeof room === "string")
  );
}

function readState(ws: WebSocket): SocketState {
  const attachment = ws.deserializeAttachment();
  // Sockets opened by an older version have no message counters.
  if (isSocketState(attachment)) return { ...emptyState(), ...attachment };
  return emptyState();
}

function writeState(ws: WebSocket, state: SocketState) {
  ws.serializeAttachment(state);
}

function joinRoom(ws: WebSocket, roomName: string) {
  const state = readState(ws);
  if (state.rooms.includes(roomName)) return;
  // The newest rooms win: they belong to the page that is open now.
  const rooms = [...state.rooms, roomName].slice(-MAX_ROOMS);
  writeState(ws, { ...state, rooms });
}

/** Counts a message. False when the socket sends more than it may. */
function countMessage(ws: WebSocket, now = Date.now()): boolean {
  const state = readState(ws);
  const isNewWindow = now - state.windowStartedAt >= MESSAGE_WINDOW_MS;
  const messageCount = isNewWindow ? 1 : state.messageCount + 1;
  writeState(ws, {
    ...state,
    messageCount,
    windowStartedAt: isNewWindow ? now : state.windowStartedAt,
  });
  return messageCount <= MAX_MESSAGES_PER_WINDOW;
}

function parseClientMessage(raw: string): ClientMessage | null {
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object") return null;
  const message = parsed as { type?: unknown; data?: unknown };
  if (typeof message.type !== "string") return null;
  if (!message.data || typeof message.data !== "object") {
    return { type: message.type, data: {} };
  }
  return { type: message.type, data: message.data as Record<string, unknown> };
}

export class RealtimeHub extends DurableObject<Env> {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "POST" && url.pathname === "/broadcast") {
      const body = (await request.json()) as {
        rooms?: unknown;
        message?: unknown;
      };

      if (
        !Array.isArray(body.rooms) ||
        !body.message ||
        typeof body.message !== "object"
      ) {
        return new Response("Bad request", { status: 400 });
      }

      for (const room of body.rooms) {
        if (typeof room === "string") {
          this.broadcastToRoom(room, body.message as Record<string, unknown>);
        }
      }

      return Response.json({ success: true });
    }

    const upgrade = request.headers.get("Upgrade");
    if (upgrade?.toLowerCase() !== "websocket") {
      return new Response("Expected WebSocket", { status: 426 });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    // Cloudflare sets this header. It is missing under `wrangler dev`.
    const ip = request.headers.get("cf-connecting-ip");
    if (ip && this.ctx.getWebSockets(ip).length >= MAX_SOCKETS_PER_IP) {
      return new Response("Too many connections", { status: 429 });
    }
    this.ctx.acceptWebSocket(server, ip ? [ip] : []);
    writeState(server, emptyState());

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    try {
      if (!countMessage(ws)) {
        ws.close(1008, "Too many messages");
        return;
      }
      if (typeof message !== "string" || message.length > MAX_MESSAGE_LENGTH) {
        return;
      }
      const parsed = parseClientMessage(message);
      if (!parsed) return;

      // Ids only ever come from the signed token, never from the message.
      const grant = await verifyRealtimeToken(
        parsed.data.token,
        this.env.INTERNAL_EMAIL_API_SECRET,
      );
      if (!grant) return;

      if (parsed.type === "join-room") {
        if (grant.role === "formViewer") {
          joinRoom(ws, getFormRoom(grant.formId));
        } else if (grant.role === "conversationViewer") {
          joinRoom(ws, getConversationRoom(grant.conversationId));
        }
        return;
      }

      if (grant.role !== "respondent") return;
      if (parsed.type === "conversation:started") {
        await this.handleStarted(ws, grant);
      } else if (parsed.type === "conversation:stopped") {
        await this.handleStopped(ws, grant);
      }
    } catch (error) {
      console.error("Error processing WebSocket message:", error);
    }
  }

  async webSocketClose(
    ws: WebSocket,
    _code: number,
    _reason: string,
    _wasClean: boolean,
  ) {
    const state = readState(ws);
    try {
      await this.handleDisconnect(state);
    } finally {
      try {
        ws.close();
      } catch {
        // The runtime already closed this socket.
      }
    }
  }

  async webSocketError(ws: WebSocket, error: unknown) {
    const conversationId = readState(ws).activeConversationId;
    console.log(
      conversationId
        ? `conversationId:${conversationId}> WebSocket error`
        : "WebSocket error",
      error,
    );
  }

  private async handleStarted(ws: WebSocket, conversation: ConversationIds) {
    const { conversationId, formId } = conversation;
    if (readState(ws).activeConversationId === conversationId) return;

    writeState(ws, {
      ...readState(ws),
      activeConversationId: conversationId,
      activeFormId: formId,
    });

    await this.callApi(
      conversationStarted(
        conversationId,
        this.env.NEXT_PUBLIC_APP_URL,
        this.env.INTERNAL_EMAIL_API_SECRET,
      ),
      `conversationId:${conversationId}> Error sending conversation:started event`,
    );

    this.broadcastToConversation(conversation, "conversation:started");
  }

  private async handleStopped(ws: WebSocket, conversation: ConversationIds) {
    // Closing the page after this must not report the same stop again.
    writeState(ws, {
      ...readState(ws),
      activeConversationId: null,
      activeFormId: null,
    });
    await this.reportStopped(conversation);
  }

  private async handleDisconnect(state: SocketState) {
    const { activeConversationId, activeFormId } = state;
    if (!isValidId(activeConversationId) || !isValidId(activeFormId)) return;

    await this.reportStopped({
      conversationId: activeConversationId,
      formId: activeFormId,
    });
  }

  private async reportStopped(conversation: ConversationIds) {
    const { conversationId } = conversation;
    await this.callApi(
      conversationStopped(
        conversationId,
        this.env.NEXT_PUBLIC_APP_URL,
        this.env.INTERNAL_EMAIL_API_SECRET,
      ),
      `conversationId:${conversationId}> Error sending conversation:stopped event`,
    );

    this.broadcastToConversation(conversation, "conversation:stopped");
  }

  private broadcastToConversation(
    { conversationId, formId }: ConversationIds,
    type: string,
  ) {
    this.broadcastToRoom(getFormRoom(formId), { type });
    this.broadcastToRoom(getConversationRoom(conversationId), { type });
  }

  private async callApi(request: Promise<unknown>, errorMessage: string) {
    const pending = request.catch((error) => {
      console.log(errorMessage, error);
    });
    this.ctx.waitUntil(pending);
    await pending;
  }

  private broadcastToRoom(roomName: string, message: Record<string, unknown>) {
    const payload = JSON.stringify(message);
    for (const client of this.ctx.getWebSockets()) {
      if (!readState(client).rooms.includes(roomName)) continue;
      if (client.readyState !== WebSocket.OPEN) continue;
      try {
        client.send(payload);
      } catch (error) {
        console.log(`Failed to broadcast to ${roomName}`, error);
      }
    }
  }
}
