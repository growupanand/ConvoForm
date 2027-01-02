import { decrypt, encrypt } from "@convoform/common";
import { Schema } from "@convoform/db";
import { eq } from "@convoform/db";
import {
  GoogleSheetsClient,
  GoogleSheetsProvider,
  createGoogleOAuthClient,
} from "@convoform/integration";
import { env } from "../env";
import type { TRPCContext } from "../trpc";
import { PublicError } from "./publicError";

export function getGoogleCredentials() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error("Missing Google OAuth credentials");
  }

  return { clientId, clientSecret, redirectUri };
}

export type GoogleConnection = typeof Schema.integration.$inferSelect;

export async function findUserGoogleConnection(
  ctx: Pick<TRPCContext, "db">,
  userId: string,
): Promise<GoogleConnection | undefined> {
  return ctx.db.query.integration.findFirst({
    where: (integration, { and, eq }) =>
      and(
        eq(integration.userId, userId),
        eq(integration.provider, "google_sheets"),
      ),
  });
}

export async function getUserGoogleConnection(
  ctx: Pick<TRPCContext, "db">,
  userId: string,
): Promise<GoogleConnection> {
  const connection = await findUserGoogleConnection(ctx, userId);

  if (!connection) {
    throw new PublicError(
      "Connect Google Sheets in Settings → Integrations before using a Google Sheet.",
    );
  }

  return connection;
}

export async function getGoogleConnectionById(
  ctx: Pick<TRPCContext, "db">,
  integrationId: string,
): Promise<GoogleConnection | undefined> {
  return ctx.db.query.integration.findFirst({
    where: (integration, { and, eq }) =>
      and(
        eq(integration.id, integrationId),
        eq(integration.provider, "google_sheets"),
      ),
  });
}

/**
 * Runs a Google Sheets call with a valid access token. Expired tokens are
 * refreshed once and written back to the encrypted Integration row.
 */
export async function withGoogleSheetsClient<T>(
  ctx: Pick<TRPCContext, "db">,
  connection: GoogleConnection,
  run: (client: GoogleSheetsClient) => Promise<T>,
): Promise<T> {
  const { clientId, clientSecret, redirectUri } = getGoogleCredentials();
  const encryptionKey = env.ENCRYPTION_KEY;

  let accessToken = await decrypt(
    connection.encryptedAccessToken,
    encryptionKey,
  );
  const refreshToken = connection.encryptedRefreshToken
    ? await decrypt(connection.encryptedRefreshToken, encryptionKey)
    : undefined;

  const expiresSoon =
    connection.expiresAt != null &&
    connection.expiresAt.getTime() < Date.now() + 60_000;

  if (!accessToken || expiresSoon) {
    if (!refreshToken) {
      throw new PublicError(
        "The Google Sheets connection has expired. Reconnect Google Sheets in Settings → Integrations.",
      );
    }

    const provider = new GoogleSheetsProvider(
      clientId,
      clientSecret,
      redirectUri,
    );
    const refreshed = await provider.refreshToken(refreshToken);
    accessToken = refreshed.accessToken;

    await ctx.db
      .update(Schema.integration)
      .set({
        encryptedAccessToken: await encrypt(accessToken, encryptionKey),
        expiresAt: refreshed.expiresAt,
        updatedAt: new Date(),
      })
      .where(eq(Schema.integration.id, connection.id));
  }

  const oauthClient = createGoogleOAuthClient({
    clientId,
    clientSecret,
    redirectUri,
    accessToken,
    refreshToken,
  });

  return run(new GoogleSheetsClient(oauthClient));
}
