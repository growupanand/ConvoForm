import { createSignedToken, readSignedToken } from "./signedToken";

const TOKEN_VERSION = "v1";

export const CONVERSATION_TOKEN_TTL_SECONDS = 60 * 60 * 24;

export type ConversationTokenPayload = {
  conversationId: string;
  formId: string;
  organizationId: string;
  /** Unix timestamp in seconds. */
  expiresAt: number;
};

type CreateConversationTokenOptions = {
  secret: string;
  expiresInSeconds?: number;
  nowSeconds?: number;
};

/**
 * Create a signed, expiring token that proves the bearer is the respondent of a
 * single conversation.
 *
 * The token is deliberately self-contained (no database row) so it can be
 * issued from a streaming route and verified on every later request.
 */
export async function createConversationToken(
  payload: Omit<ConversationTokenPayload, "expiresAt">,
  {
    secret,
    expiresInSeconds = CONVERSATION_TOKEN_TTL_SECONDS,
    nowSeconds = Math.floor(Date.now() / 1000),
  }: CreateConversationTokenOptions,
): Promise<string> {
  const tokenPayload: ConversationTokenPayload = {
    ...payload,
    expiresAt: nowSeconds + expiresInSeconds,
  };

  return createSignedToken(TOKEN_VERSION, tokenPayload, secret);
}

/**
 * Verify a conversation token. Returns `null` for anything malformed, expired,
 * signed with another secret, or not bound to the expected conversation.
 */
export async function verifyConversationToken(
  token: string,
  {
    secret,
    conversationId,
    nowSeconds = Math.floor(Date.now() / 1000),
  }: {
    secret: string;
    conversationId?: string;
    nowSeconds?: number;
  },
): Promise<ConversationTokenPayload | null> {
  const payload = await readSignedToken(TOKEN_VERSION, token, secret);
  if (!isConversationTokenPayload(payload)) {
    return null;
  }

  if (payload.expiresAt <= nowSeconds) {
    return null;
  }

  if (conversationId && payload.conversationId !== conversationId) {
    return null;
  }

  return payload;
}

function isConversationTokenPayload(
  value: unknown,
): value is ConversationTokenPayload {
  if (!value || typeof value !== "object") {
    return false;
  }

  const payload = value as Record<string, unknown>;
  return (
    typeof payload.conversationId === "string" &&
    payload.conversationId.length > 0 &&
    typeof payload.formId === "string" &&
    payload.formId.length > 0 &&
    typeof payload.organizationId === "string" &&
    payload.organizationId.length > 0 &&
    typeof payload.expiresAt === "number" &&
    Number.isFinite(payload.expiresAt)
  );
}
