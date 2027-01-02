import { constantTimeEqual, deriveSecret } from "@convoform/common";
import { RealtimeHub } from "./realtimeHub";
import { WebhookDeliveryWorkflow } from "./webhookDeliveryWorkflow/workflow";

export { RealtimeHub, WebhookDeliveryWorkflow };

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/healthcheck") {
      return Response.json({
        status: "ok",
        timestamp: new Date().toISOString(),
      });
    }

    if (url.pathname === "/broadcast" && request.method === "POST") {
      const sharedSecret = env.INTERNAL_EMAIL_API_SECRET;
      const authorization = request.headers.get("authorization") ?? "";

      if (
        !sharedSecret ||
        !constantTimeEqual(
          authorization,
          `Bearer ${await deriveSecret(sharedSecret, "realtime-broadcast")}`,
        )
      ) {
        return new Response("Unauthorized", { status: 401 });
      }

      const id = env.REALTIME.idFromName("global");
      return env.REALTIME.get(id).fetch(request);
    }

    const upgrade = request.headers.get("Upgrade");
    if (upgrade?.toLowerCase() === "websocket") {
      if (!isAllowedOrigin(request.headers.get("Origin"), env)) {
        return new Response("Forbidden", { status: 403 });
      }

      const id = env.REALTIME.idFromName("global");
      return env.REALTIME.get(id).fetch(request);
    }

    if (upgrade) {
      return new Response("Expected WebSocket", { status: 426 });
    }

    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;

/**
 * `ALLOWED_ORIGINS` is a comma-separated list. Empty or `*` lets every origin
 * connect, and the signed tokens alone protect the rooms.
 */
function isAllowedOrigin(origin: string | null, env: Env): boolean {
  const allowed = (env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  return (
    allowed.length === 0 ||
    allowed.includes("*") ||
    (origin !== null && allowed.includes(origin))
  );
}
