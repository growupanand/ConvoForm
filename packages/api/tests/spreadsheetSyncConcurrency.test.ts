import { afterAll, beforeEach, describe, expect, it, mock } from "bun:test";
import { formSpreadsheet, formSpreadsheetSync } from "@convoform/db/src/schema";
import { PgDialect } from "drizzle-orm/pg-core";

type SyncStatus = "pending" | "success" | "failed";

interface SyncRow {
  id: string;
  formSpreadsheetId: string;
  conversationId: string;
  status: SyncStatus;
  error: string | null;
  syncedAt: Date | null;
  updatedAt: Date;
}

const dialect = new PgDialect();
let appendCalls = 0;
let appendError: Error | undefined;
/** Google connections by the user who owns them. */
let connections: Record<string, { id: string; userId: string }> = {};

// Bun keeps module mocks for the test files that run after this one, so keep
// the exports they need.
const actualGoogle = await import("../src/lib/google");
const actualSpreadsheetGoogle = await import("../src/lib/spreadsheet/google");

mock.module("../src/lib/google", () => ({
  ...actualGoogle,
  getGoogleConnectionById: async (_ctx: unknown, id: string) =>
    Object.values(connections).find((connection) => connection.id === id),
  findUserGoogleConnection: async (_ctx: unknown, userId: string) =>
    connections[userId],
  withGoogleSheetsClient: async (
    _ctx: unknown,
    _connection: unknown,
    run: (client: unknown) => Promise<unknown>,
  ) => run({}),
}));

mock.module("../src/lib/spreadsheet/google", () => ({
  ...actualSpreadsheetGoogle,
  appendGoogleSheetRow: async () => {
    if (appendError) throw appendError;
    appendCalls += 1;
  },
}));

const { syncConversationToSpreadsheet } = await import(
  "../src/actions/spreadsheet/syncConversation"
);

afterAll(() => {
  mock.restore();
});

const source = {
  id: "source-1",
  formId: "form-1",
  organizationId: "org-1",
  sourceType: "google_sheet" as const,
  spreadsheetId: "spreadsheet-1",
  tabTitle: "Leads",
  headerRow: 1,
  columnMapping: [
    {
      columnIndex: 0,
      columnLetter: "A",
      headerText: "Name",
      selected: true,
      formFieldId: "field-1",
    },
  ],
  integrationId: "integration-1",
};

const conversation = {
  id: "conversation-1",
  formId: "form-1",
  finishedAt: new Date("2026-12-01T10:00:00.000Z"),
  metaData: {},
  formFieldResponses: [{ id: "field-1", fieldValue: "Asha" }],
};

function asColumnValuePair(value: unknown) {
  if (!value || typeof value !== "object") return undefined;
  const candidate = value as { column?: unknown; value?: unknown };
  if (!("column" in candidate) || !("value" in candidate)) return undefined;

  const column = candidate.column as { name?: string } | string;
  return {
    column: typeof column === "string" ? column : column.name ?? "",
    value: candidate.value,
  };
}

function conditionPairs(
  condition: unknown,
): Array<{ column: string; value: unknown }> {
  if (!condition || typeof condition !== "object") return [];

  const candidate = condition as {
    toQuery?: unknown;
    conditions?: unknown[];
  };

  if (typeof candidate.toQuery === "function") {
    const { sql, params } = dialect.sqlToQuery(condition as never);
    const pairs: Array<{ column: string; value: unknown }> = [];

    for (const match of sql.matchAll(/"([^"]+)" = \$(\d+)/g)) {
      pairs.push({
        column: match[1] as string,
        value: params[Number(match[2]) - 1],
      });
    }

    for (const param of params) {
      const pair = asColumnValuePair(param);
      if (pair) pairs.push(pair);
    }

    return pairs;
  }

  const direct = asColumnValuePair(candidate);
  if (direct) return [direct];

  if (Array.isArray(candidate.conditions)) {
    return candidate.conditions.flatMap(conditionPairs);
  }

  return [];
}

function matches(row: Record<string, unknown>, condition: unknown): boolean {
  const pairs = conditionPairs(condition);
  if (pairs.length === 0) return false;

  return pairs.every(({ column, value }) => row[column] === value);
}

function createHarness() {
  const row: SyncRow = {
    id: "sync-1",
    formSpreadsheetId: "source-1",
    conversationId: "conversation-1",
    status: "failed",
    error: "previous failure",
    syncedAt: null,
    updatedAt: new Date("2026-12-01T09:00:00.000Z"),
  };

  // Hold both requests after they have read the row, so both see "failed"
  // before either one gets a chance to claim it.
  const bothRead = Promise.withResolvers<void>();
  let reads = 0;

  const findSync = async () => {
    const snapshot = { ...row };
    reads += 1;
    if (reads === 2) bothRead.resolve();
    await bothRead.promise;
    return snapshot;
  };

  const update = (table: unknown) => ({
    set: (values: Partial<SyncRow>) => ({
      where: (condition: unknown) => {
        const changed =
          table === formSpreadsheetSync &&
          matches(row as unknown as Record<string, unknown>, condition)
            ? [{ ...row, ...values }]
            : [];

        if (changed.length > 0) {
          Object.assign(row, values);
        }

        return {
          returning: async () => changed,
        };
      },
    }),
  });

  const ctx = {
    db: {
      query: {
        form: {
          findFirst: async () => ({ userId: "user-1", hiddenFields: [] }),
        },
        formSpreadsheet: {
          findFirst: async () => source,
        },
        formSpreadsheetSync: {
          findFirst: findSync,
        },
        organizationMember: {
          findFirst: async () => ({ role: "owner" }),
        },
      },
      insert: () => {
        throw new Error("the failed row already exists");
      },
      update,
      delete: () => {
        throw new Error("unexpected delete");
      },
    },
  } as never;

  return { ctx, row };
}

describe("spreadsheet sync concurrency", () => {
  it("appends once when two retries claim the same failed conversation", async () => {
    appendCalls = 0;
    connections = { "user-1": { id: "integration-1", userId: "user-1" } };
    const { ctx, row } = createHarness();

    const results = await Promise.all([
      syncConversationToSpreadsheet(conversation as never, ctx),
      syncConversationToSpreadsheet(conversation as never, ctx),
    ]);

    expect(appendCalls).toBe(1);
    expect(results.map((result) => result.status).sort()).toEqual([
      "already_synced",
      "success",
    ]);
    expect(row.status).toBe("success");
  });
});

describe("spreadsheet sync connection owner", () => {
  /** Syncs a new response, where only `members` are in the organization. */
  async function sync({
    members,
    retriedBy,
  }: { members: string[]; retriedBy?: string }) {
    appendCalls = 0;
    const row: Partial<SyncRow> = {};
    const updatedSource: { integrationId?: string; lastSyncError?: string } =
      {};

    const ctx = {
      db: {
        query: {
          form: {
            findFirst: async () => ({ userId: "creator", hiddenFields: [] }),
          },
          formSpreadsheet: { findFirst: async () => source },
          formSpreadsheetSync: { findFirst: async () => undefined },
          organizationMember: {
            findFirst: async ({ where }: { where: unknown }) =>
              conditionPairs(where).some(
                ({ column, value }) =>
                  column === "userId" && members.includes(value as string),
              )
                ? { role: "admin" }
                : undefined,
          },
        },
        insert: () => ({
          values: () => ({
            onConflictDoNothing: () => ({
              returning: async () => [{ id: "sync-1" }],
            }),
          }),
        }),
        update: (table: unknown) => ({
          set: (values: object) => ({
            where: async () => {
              if (table === formSpreadsheetSync) Object.assign(row, values);
              if (table === formSpreadsheet) {
                Object.assign(updatedSource, values);
              }
            },
          }),
        }),
      },
    } as never;

    const result = await syncConversationToSpreadsheet(
      conversation as never,
      ctx,
      { retriedBy },
    );

    return { result, row, updatedSource };
  }

  beforeEach(() => {
    appendError = undefined;
    connections = {
      connector: { id: "integration-1", userId: "connector" },
      creator: { id: "integration-creator", userId: "creator" },
      admin: { id: "integration-admin", userId: "admin" },
    };
  });

  it("writes while the person who connected the sheet is a member", async () => {
    const { result, updatedSource } = await sync({ members: ["connector"] });

    expect(result.status).toBe("success");
    expect(updatedSource.integrationId).toBe("integration-1");
  });

  it("records a failed row when nobody left can write it", async () => {
    const { result, row, updatedSource } = await sync({ members: ["admin"] });

    expect(result.status).toBe("failed");
    expect(appendCalls).toBe(0);
    expect(row.status).toBe("failed");
    expect(row.error).toContain("no longer in the organization");
    expect(updatedSource.lastSyncError).toBe(row.error as string);
    expect(updatedSource.integrationId).toBeUndefined();
  });

  it("falls back to the form creator only while they are a member", async () => {
    const { result, updatedSource } = await sync({ members: ["creator"] });

    expect(result.status).toBe("success");
    expect(updatedSource.integrationId).toBe("integration-creator");
  });

  it("uses the account of the admin who retries, and remembers it", async () => {
    const { result, updatedSource } = await sync({
      members: ["admin"],
      retriedBy: "admin",
    });

    expect(result.status).toBe("success");
    expect(appendCalls).toBe(1);
    expect(updatedSource.integrationId).toBe("integration-admin");
  });

  it("does not switch the form to an account that cannot write", async () => {
    appendError = new Error("Google denied access");

    const { result, updatedSource } = await sync({
      members: ["admin"],
      retriedBy: "admin",
    });

    expect(result).toEqual({ status: "failed", error: "Google denied access" });
    expect(updatedSource.integrationId).toBeUndefined();
  });
});
