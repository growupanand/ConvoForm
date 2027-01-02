import { describe, expect, it, mock } from "bun:test";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

mock.module("@convoform/db/src/env", () => ({
  env: { DATABASE_URL: "postgresql://localhost/test" },
  databaseEnvSchema: {},
}));

const { consumeGoogleOAuthState, createGoogleOAuthState, getGoogleOAuthFlow } =
  await import("../src/lib/googleOAuthState");

type Row = { id: string; identifier: string; value: string; expiresAt: Date };

/** Keeps rows in memory and matches them on the values in the real query. */
function createDb() {
  const rows: Row[] = [];

  return {
    rows,
    insert: () => ({ values: async (row: Row) => void rows.push(row) }),
    delete: () => ({
      where: (condition: SQL) => {
        const { params } = new PgDialect().sqlToQuery(condition);
        const [identifier, value] = params;
        return {
          returning: async () => {
            const index = rows.findIndex(
              (row) =>
                row.identifier === identifier &&
                row.value === value &&
                row.expiresAt > new Date(),
            );
            return index === -1 ? [] : rows.splice(index, 1);
          },
        };
      },
    }),
  };
}

const flow = "integration_google_sheets" as const;

describe("google oauth state", () => {
  it("works once in the session that created it", async () => {
    const db = createDb();
    const ctx = { db } as never;
    const state = await createGoogleOAuthState(
      { flow, sessionId: "session_1" },
      ctx,
    );

    expect(getGoogleOAuthFlow(state)).toBe(flow);
    const input = { state, flow, sessionId: "session_1" };
    expect(await consumeGoogleOAuthState(input, ctx)).toBe(true);
    expect(await consumeGoogleOAuthState(input, ctx)).toBe(false);
  });

  it("rejects another session, another flow and a fixed value", async () => {
    const db = createDb();
    const ctx = { db } as never;
    const state = await createGoogleOAuthState(
      { flow, sessionId: "session_1" },
      ctx,
    );

    for (const input of [
      { state, flow, sessionId: "session_2" },
      { state, flow: "form_import" as const, sessionId: "session_1" },
      { state: flow, flow, sessionId: "session_1" },
    ]) {
      expect(await consumeGoogleOAuthState(input, ctx)).toBe(false);
    }
    expect(db.rows).toHaveLength(1);
  });

  it("rejects an expired state and never stores the state itself", async () => {
    const db = createDb();
    const ctx = { db } as never;
    const owner = { flow, sessionId: "session_1" };
    const state = await createGoogleOAuthState(owner, ctx);

    expect(JSON.stringify(db.rows)).not.toContain(state);
    for (const row of db.rows) row.expiresAt = new Date(Date.now() - 1);
    expect(await consumeGoogleOAuthState({ ...owner, state }, ctx)).toBe(false);
  });
});

describe("integration.callback", () => {
  it("does not exchange a code when the state is not the caller's", async () => {
    process.env.GOOGLE_CLIENT_ID = "id";
    process.env.GOOGLE_CLIENT_SECRET = "secret";
    process.env.GOOGLE_REDIRECT_URI = "http://localhost:3000/callback";
    const exchange = mock(async () => ({ accessToken: "token" }));
    const { GoogleSheetsProvider } = await import("@convoform/integration");
    GoogleSheetsProvider.prototype.callback = exchange;

    const { integrationRouter } = await import("../src/router/integration");
    const { createCaller } = await import("../src/trpc");
    const caller = createCaller(integrationRouter)({
      db: createDb(),
      auth: {
        userId: "user_1",
        orgId: "org_1",
        orgRole: "owner",
        session: { id: "session_1" },
      },
      user: { id: "user_1" },
      headers: new Headers(),
    } as never);

    await expect(
      caller.callback({ provider: "google_sheets", code: "c", state: flow }),
    ).rejects.toThrow("expired");
    expect(exchange).not.toHaveBeenCalled();
  });
});
