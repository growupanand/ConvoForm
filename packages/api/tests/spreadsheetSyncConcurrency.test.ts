import { afterAll, describe, expect, it, mock } from "bun:test";
import { formSpreadsheetSync } from "@convoform/db/src/schema";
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

mock.module("../src/lib/google", () => ({
  getGoogleConnectionById: async () => ({
    id: "integration-1",
    provider: "google_sheets",
  }),
  findUserGoogleConnection: async () => undefined,
  withGoogleSheetsClient: async (
    _ctx: unknown,
    _connection: unknown,
    run: (client: unknown) => Promise<unknown>,
  ) => run({}),
}));

mock.module("../src/lib/spreadsheet/google", () => ({
  appendGoogleSheetRow: async () => {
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
