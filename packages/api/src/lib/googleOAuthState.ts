import { and, eq, gt, like, lt } from "@convoform/db";
import { verification } from "@convoform/db/src/schema";
import type { TRPCContext } from "../trpc";

const STATE_TTL_MS = 10 * 60 * 1000;
const IDENTIFIER_PREFIX = "google-oauth:";

/** What the browser does with the Google account once it is approved. */
export type GoogleOAuthFlow = "integration_google_sheets" | "form_import";

type StateOwner = { flow: GoogleOAuthFlow; sessionId: string };

/** Reads the flow from a `state` value. It proves nothing on its own. */
export function getGoogleOAuthFlow(
  state: string | null | undefined,
): GoogleOAuthFlow | null {
  const flow = state?.split(".")[0];
  return flow === "integration_google_sheets" || flow === "form_import"
    ? flow
    : null;
}

/**
 * Creates the OAuth `state` for one Google sign-in. It is random, expires after
 * ten minutes and works once, only in the session that started the flow.
 */
export async function createGoogleOAuthState(
  { flow, sessionId }: StateOwner,
  ctx: Pick<TRPCContext, "db">,
): Promise<string> {
  const state = `${flow}.${randomHex(32)}`;

  await ctx.db
    .delete(verification)
    .where(
      and(
        like(verification.identifier, `${IDENTIFIER_PREFIX}%`),
        lt(verification.expiresAt, new Date()),
      ),
    );
  await ctx.db.insert(verification).values({
    id: crypto.randomUUID(),
    identifier: await getIdentifier(state),
    value: getOwnerValue({ flow, sessionId }),
    expiresAt: new Date(Date.now() + STATE_TTL_MS),
  });

  return state;
}

/**
 * Checks and uses up a `state`. Deleting and checking in one statement means
 * two requests can never both use it.
 */
export async function consumeGoogleOAuthState(
  { state, flow, sessionId }: StateOwner & { state: string },
  ctx: Pick<TRPCContext, "db">,
): Promise<boolean> {
  const used = await ctx.db
    .delete(verification)
    .where(
      and(
        eq(verification.identifier, await getIdentifier(state)),
        eq(verification.value, getOwnerValue({ flow, sessionId })),
        gt(verification.expiresAt, new Date()),
      ),
    )
    .returning({ id: verification.id });

  return used.length === 1;
}

function getOwnerValue({ flow, sessionId }: StateOwner) {
  return `${flow}:${sessionId}`;
}

/** Only a hash is stored, so a database read does not reveal a usable state. */
async function getIdentifier(state: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(state),
  );
  return `${IDENTIFIER_PREFIX}${toHex(new Uint8Array(digest))}`;
}

function randomHex(byteLength: number) {
  return toHex(crypto.getRandomValues(new Uint8Array(byteLength)));
}

function toHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}
