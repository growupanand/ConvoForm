/**
 * ============================================
 * ----------- CHANNEL SERVER -----------------
 * ============================================
 *
 * Runtime-agnostic HTTP handler for channel webhooks.
 *
 * Uses the standard Web `Request` / `Response` API, making it
 * compatible with any runtime:
 *
 * - **Bun**: `Bun.serve({ fetch: server.handleRequest })`
 * - **Vercel**: `export default server.handleRequest` (or wrap in Next.js route)
 * - **Cloudflare Workers**: `export default { fetch: server.handleRequest }`
 *
 * All business logic (webhook routing, adapter management,
 * conversation handling) lives here. Runtime-specific apps
 * are thin wrappers.
 */

import {
  ConversationAccessError,
  DailyResponseLimitError,
} from "@convoform/api/src/actions/conversation";
import { constantTimeEqual, decrypt, deriveSecret } from "@convoform/common";
import type { ILogger } from "@convoform/logger";
import { enforceRateLimit, isRateLimitError } from "@convoform/rate-limiter";
import { type EdgeTracer, createEdgeTracer } from "@convoform/tracing";
import { TelegramAdapter } from "../adapters/telegram-adapter";
import { ChannelAnalytics } from "../analytics";
import { ChannelConversationHandler } from "../channel-conversation-handler";
import type { SessionManager } from "../session-manager";
import type {
  ChannelServerOperations,
  TelegramChannelConfig,
} from "./operations";

/**
 * Configuration for creating a ChannelServer.
 *
 * @example
 * ```ts
 * const config: ChannelServerConfig = {
 *   sessionManager: new InMemorySessionManager(),
 *   encryptionKey: process.env.ENCRYPTION_KEY ?? "",
 *   operations: buildChannelServerOperations(),
 *   controlSecret: process.env.INTERNAL_EMAIL_API_SECRET,
 * };
 * ```
 */
export interface ChannelServerConfig {
  /** Session manager implementation (in-memory or DB-backed) */
  sessionManager: SessionManager;
  /** Encryption key for decrypting stored bot tokens */
  encryptionKey: string;
  /** Database operations for conversations and channel connections */
  operations: ChannelServerOperations;
  /**
   * Shared secret the web app sends as `Authorization: Bearer <secret>` to set
   * up or tear down a bot. Without it every setup and teardown is refused.
   */
  controlSecret?: string;
  /** Optional logger instance (defaults to singleton via getLogger()) */
  logger?: ILogger;
  /** Optional EdgeTracer instance (defaults to createEdgeTracer("channel-server")) */
  tracer?: EdgeTracer;
}

/**
 * Runtime-agnostic channel server.
 *
 * Routes incoming HTTP requests to the appropriate channel handler
 * (Telegram webhook, setup, teardown, health check) and returns
 * standard Web `Response` objects.
 *
 * @example
 * ```ts
 * // Bun persistent server
 * const server = new ChannelServer({
 *   sessionManager: new InMemorySessionManager(),
 *   encryptionKey: process.env.ENCRYPTION_KEY ?? "",
 *   operations: buildChannelServerOperations(),
 *   controlSecret: process.env.INTERNAL_EMAIL_API_SECRET,
 * });
 * Bun.serve({ port: 4001, fetch: (req) => server.handleRequest(req) });
 *
 * // Vercel serverless (Next.js API route)
 * export async function POST(req: Request) {
 *   return server.handleRequest(req);
 * }
 * ```
 */
export class ChannelServer {
  private sessionManager: SessionManager;
  private encryptionKey: string;
  private operations: ChannelServerOperations;
  private controlSecret: string | undefined;
  private conversationHandler: ChannelConversationHandler;
  private analytics: ChannelAnalytics;
  private tracer: EdgeTracer;

  /** Cache of TelegramAdapter instances per botId (channelIdentifier) */
  private telegramAdapters = new Map<string, TelegramAdapter>();

  constructor(config: ChannelServerConfig) {
    this.sessionManager = config.sessionManager;
    this.encryptionKey = config.encryptionKey;
    this.operations = config.operations;
    this.controlSecret = config.controlSecret;
    this.tracer = config.tracer ?? createEdgeTracer("channel-server");
    this.analytics = new ChannelAnalytics(config.logger);
    this.conversationHandler = new ChannelConversationHandler(
      this.sessionManager,
      config.logger,
      this.tracer,
    );
  }

  /**
   * Get the session manager instance.
   * Useful for runtime-specific operations like periodic cleanup.
   *
   * @returns The session manager used by this server
   *
   * @example
   * ```ts
   * const sm = server.getSessionManager();
   * if (sm instanceof InMemorySessionManager) {
   *   sm.clearExpiredSessions(2 * 60 * 60 * 1000);
   * }
   * ```
   */
  getSessionManager(): SessionManager {
    return this.sessionManager;
  }

  /**
   * Main entry point — route an incoming HTTP request to the
   * appropriate handler and return a Response.
   *
   * Routes:
   * - `GET  /healthcheck`              → Health check
   * - `POST /webhook/telegram/:botId`  → Telegram webhook
   * - `POST /setup/telegram`           → Register Telegram webhook (web app only)
   * - `POST /teardown/telegram`        → Deregister Telegram webhook (web app only)
   *
   * @param req - The incoming HTTP request (standard Web API)
   * @returns The HTTP response
   *
   * @example
   * ```ts
   * // Works with any runtime that uses standard Request/Response
   * const response = await server.handleRequest(request);
   * ```
   */
  async handleRequest(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const { pathname } = url;

    // Health check
    if (pathname === "/healthcheck") {
      return this.handleHealthCheck();
    }

    // Telegram webhook: POST /webhook/telegram/:botId
    const telegramWebhookMatch = pathname.match(/^\/webhook\/telegram\/(.+)$/);
    if (req.method === "POST" && telegramWebhookMatch) {
      const botId = telegramWebhookMatch[1] ?? "";
      return this.handleTelegramWebhook(req, botId);
    }

    // Telegram setup: POST /setup/telegram
    if (req.method === "POST" && pathname === "/setup/telegram") {
      return (
        (await this.rejectUnauthorizedControlRequest(req)) ??
        this.handleTelegramSetup(req)
      );
    }

    // Telegram teardown: POST /teardown/telegram
    if (req.method === "POST" && pathname === "/teardown/telegram") {
      return (
        (await this.rejectUnauthorizedControlRequest(req)) ??
        this.handleTelegramTeardown(req)
      );
    }

    return new Response("Not Found", { status: 404 });
  }

  // ── Private Handlers ──────────────────────────────────────

  /**
   * Setup and teardown change where Telegram sends a bot's messages, so only
   * the web app may call them. Telegram itself never does.
   *
   * @returns A 401 response to send back, or null when the caller is allowed
   */
  private async rejectUnauthorizedControlRequest(
    req: Request,
  ): Promise<Response | null> {
    const authorization = req.headers.get("authorization") ?? "";

    if (
      this.controlSecret &&
      constantTimeEqual(
        authorization,
        `Bearer ${await deriveSecret(this.controlSecret, "channel-control")}`,
      )
    ) {
      return null;
    }

    this.analytics.trackError(
      "control_request",
      this.controlSecret
        ? "Unauthorized control request"
        : "Control requests are refused because INTERNAL_EMAIL_API_SECRET is not set",
      { channelType: "telegram" },
    );
    return new Response("Unauthorized", { status: 401 });
  }

  private handleHealthCheck(): Response {
    return new Response(
      JSON.stringify({
        status: "ok",
        timestamp: new Date().toISOString(),
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }

  /**
   * Get or create a TelegramAdapter for a given bot's channel connection.
   *
   * Always checks the DB to verify the connection is enabled, even if the
   * adapter is cached. This ensures toggling `enabled` in the UI takes effect
   * immediately without requiring a server restart.
   */
  private async getTelegramAdapter(botId: string) {
    const connection = await this.operations.getChannelConnection(
      botId,
      "telegram",
    );
    if (!connection) {
      this.telegramAdapters.delete(botId);
      return null;
    }

    const cached = this.telegramAdapters.get(botId);
    if (cached) {
      return {
        adapter: cached,
        formId: connection.formId,
        channelConfig: connection.channelConfig,
      };
    }

    const config = connection.channelConfig as unknown as TelegramChannelConfig;
    const botToken = await decrypt(config.botToken, this.encryptionKey);

    const adapter = new TelegramAdapter({
      botToken,
      secretToken: config.secretToken,
    });

    this.telegramAdapters.set(botId, adapter);
    return {
      adapter,
      formId: connection.formId,
      channelConfig: connection.channelConfig,
    };
  }

  /**
   * Handle incoming Telegram webhook update.
   *
   * Flow:
   * 1. Look up channel connection by bot ID
   * 2. Verify webhook authenticity
   * 3. Parse incoming message
   * 4. Check if a form is assigned — if not, send friendly message
   * 5. Process through ChannelConversationHandler
   * 6. Send response back via Telegram
   */
  private async handleTelegramWebhook(
    request: Request,
    botId: string,
  ): Promise<Response> {
    const timer = this.analytics.startRequestTrace(
      "telegram",
      "handle_webhook",
    );

    try {
      const result = await this.getTelegramAdapter(botId);
      if (!result) {
        this.analytics.trackError("handle_webhook", "No channel connection", {
          botId,
          channelType: "telegram",
        });
        return new Response(
          JSON.stringify({ error: "Channel not configured for this bot" }),
          { status: 404, headers: { "Content-Type": "application/json" } },
        );
      }

      const { adapter, formId } = result;
      timer.checkpoint("adapter_resolved");

      const isValid = await adapter.verifyWebhook(request);
      if (!isValid) {
        this.analytics.trackError("handle_webhook", "Unauthorized webhook", {
          botId,
          channelType: "telegram",
        });
        return new Response("Unauthorized", { status: 401 });
      }
      timer.checkpoint("webhook_verified");

      const body = await request.json();
      const message = adapter.parseIncoming(body);

      if (!message) {
        timer.end({ skipped: true, reason: "non_message_update" });
        return new Response("OK", { status: 200 });
      }

      this.analytics.trackWebhookReceived("telegram", botId, message.senderId);
      timer.checkpoint("message_parsed");

      if (!formId) {
        await adapter.sendMessage(message.senderId, {
          text: "This bot is not connected to any form yet. Please ask the form owner to assign a form to this bot.",
        });
        timer.end({ skipped: true, reason: "no_form_assigned" });
        return new Response("OK", { status: 200 });
      }

      // Start a tracing span for the webhook handling
      const span = this.tracer.startSpan("channel.handle_webhook", {
        "conversation.form_id": formId,
      });

      const responseText = await enforceRateLimit
        .CONVERSATION_ANSWER(`telegram:${botId}:${message.senderId}`)
        .then(() =>
          this.conversationHandler.handleMessage(message, {
            formId,
            operations: this.operations,
          }),
        )
        .catch((error: unknown) => {
          // Without this the respondent would get no reply at all.
          if (
            error instanceof DailyResponseLimitError ||
            isRateLimitError(error) ||
            error instanceof ConversationAccessError
          ) {
            return error.message;
          }
          throw error;
        });
      timer.checkpoint("conversation_handled");

      // Get conversationId from the tracer (set by the conversation handler)
      const conversationId = this.tracer.getCurrentTraceId() ?? undefined;

      await adapter.sendMessage(message.senderId, { text: responseText });

      this.analytics.trackResponseSent(
        "telegram",
        botId,
        message.senderId,
        responseText.length,
        conversationId,
      );

      const totalMs = timer.end({ success: true });

      this.analytics.trackMessageProcessed(
        "telegram",
        botId,
        message.senderId,
        formId,
        totalMs,
        conversationId,
      );

      span.end();

      return new Response("OK", { status: 200 });
    } catch (error) {
      this.analytics.trackError("handle_webhook", error, {
        botId,
        channelType: "telegram",
      });
      timer.end({ success: false });
      return new Response("OK", { status: 200 });
    }
  }

  /**
   * Handle webhook setup request.
   * Registers the webhook URL with Telegram for a given bot.
   *
   * Body: { channelIdentifier: string, webhookBaseUrl: string }
   */
  private async handleTelegramSetup(request: Request): Promise<Response> {
    try {
      const { channelIdentifier, webhookBaseUrl } = (await request.json()) as {
        channelIdentifier: string;
        webhookBaseUrl: string;
      };

      if (!channelIdentifier || !webhookBaseUrl) {
        return new Response(
          JSON.stringify({
            error: "Missing channelIdentifier or webhookBaseUrl",
          }),
          { status: 400, headers: { "Content-Type": "application/json" } },
        );
      }

      const result = await this.getTelegramAdapter(channelIdentifier);
      if (!result) {
        return new Response(
          JSON.stringify({
            error: "No Telegram channel connection for this bot",
          }),
          { status: 404, headers: { "Content-Type": "application/json" } },
        );
      }

      const webhookUrl = `${webhookBaseUrl}/webhook/telegram/${channelIdentifier}`;
      const apiResult = await result.adapter.setWebhook(webhookUrl);

      if (apiResult.ok) {
        const config = result.channelConfig as Record<string, unknown>;
        await this.operations.updateChannelConnectionConfig(
          channelIdentifier,
          "telegram",
          { ...config, webhookUrl },
        );
      }

      this.analytics.trackWebhookSetup(
        "telegram",
        channelIdentifier,
        apiResult.ok,
      );

      return new Response(JSON.stringify(apiResult), {
        status: apiResult.ok ? 200 : 500,
        headers: { "Content-Type": "application/json" },
      });
    } catch (error) {
      this.analytics.trackError("webhook_setup", error, {
        channelType: "telegram",
      });
      return new Response(
        JSON.stringify({ error: "Failed to setup webhook" }),
        { status: 500, headers: { "Content-Type": "application/json" } },
      );
    }
  }

  /**
   * Handle webhook teardown request.
   * Deregisters the webhook from Telegram and clears the cached adapter.
   *
   * Body: { channelIdentifier: string }
   */
  private async handleTelegramTeardown(request: Request): Promise<Response> {
    try {
      const { channelIdentifier } = (await request.json()) as {
        channelIdentifier: string;
      };

      if (!channelIdentifier) {
        return new Response(
          JSON.stringify({ error: "Missing channelIdentifier" }),
          { status: 400, headers: { "Content-Type": "application/json" } },
        );
      }

      let teardownSuccess = false;

      const cached = this.telegramAdapters.get(channelIdentifier);
      if (cached) {
        const apiResult = await cached.deleteWebhook();
        teardownSuccess = apiResult.ok;
      } else {
        const connection =
          await this.operations.getChannelConnectionForTeardown(
            channelIdentifier,
            "telegram",
          );
        if (connection) {
          const config =
            connection.channelConfig as unknown as TelegramChannelConfig;
          const botToken = await decrypt(config.botToken, this.encryptionKey);
          const adapter = new TelegramAdapter({
            botToken,
            secretToken: config.secretToken,
          });
          const apiResult = await adapter.deleteWebhook();
          teardownSuccess = apiResult.ok;
        } else {
          teardownSuccess = true; // Nothing to teardown
        }
      }

      this.analytics.trackWebhookTeardown(
        "telegram",
        channelIdentifier,
        teardownSuccess,
      );

      this.telegramAdapters.delete(channelIdentifier);

      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    } catch (error) {
      this.analytics.trackError("webhook_teardown", error, {
        channelType: "telegram",
      });
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
  }
}
