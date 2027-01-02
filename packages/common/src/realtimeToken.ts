import { CONVERSATION_TOKEN_TTL_SECONDS } from "./conversationToken";
import { deriveSecret } from "./internalRequest";
import { createSignedToken, readSignedToken } from "./signedToken";

const TOKEN_VERSION = "rt1";

const VIEWER_TTL_SECONDS = 10 * 60;

/** What the bearer may do on the realtime server. */
export type RealtimeGrant =
  /** Listen to the activity of one form. */
  | { role: "formViewer"; formId: string }
  /** Listen to the activity of one conversation. */
  | { role: "conversationViewer"; conversationId: string }
  /** Report the activity of their own conversation. */
  | { role: "respondent"; formId: string; conversationId: string };

/**
 * Creates the token a browser shows the realtime server. The web app checks
 * access first; the realtime server only checks the signature.
 */
export async function createRealtimeToken(
  grant: RealtimeGrant,
  sharedSecret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<string> {
  // A viewer uses the token once, to join. A respondent keeps it until they
  // finish, which can take as long as the conversation itself.
  const ttl =
    grant.role === "respondent"
      ? CONVERSATION_TOKEN_TTL_SECONDS
      : VIEWER_TTL_SECONDS;

  return createSignedToken(
    TOKEN_VERSION,
    { ...grant, expiresAt: nowSeconds + ttl },
    await deriveSecret(sharedSecret, "realtime-token"),
  );
}

export async function verifyRealtimeToken(
  token: unknown,
  sharedSecret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<RealtimeGrant | null> {
  if (typeof token !== "string" || !sharedSecret) {
    return null;
  }

  const payload = await readSignedToken(
    TOKEN_VERSION,
    token,
    await deriveSecret(sharedSecret, "realtime-token"),
  );
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const { role, formId, conversationId, expiresAt } = payload as Record<
    string,
    unknown
  >;
  if (typeof expiresAt !== "number" || expiresAt <= nowSeconds) {
    return null;
  }

  if (role === "formViewer" && isId(formId)) {
    return { role, formId };
  }
  if (role === "conversationViewer" && isId(conversationId)) {
    return { role, conversationId };
  }
  if (role === "respondent" && isId(formId) && isId(conversationId)) {
    return { role, formId, conversationId };
  }
  return null;
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}
