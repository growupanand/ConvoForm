import { beforeEach, describe, expect, it, mock } from "bun:test";
import { buildResponseCompletedPayload } from "../src/actions/webhook/buildWebhookPayload";
import { formatFieldValueForExport } from "../src/lib/videoAnswer";
import { conversationRouter } from "../src/router/conversation";

function collectSqlParts(value: unknown): string {
  const parts: string[] = [];

  const walk = (node: unknown) => {
    if (!node) return;
    if (typeof node === "string") {
      parts.push(node);
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (typeof node !== "object") return;

    const record = node as Record<string, unknown>;
    if (record.value !== undefined) walk(record.value);
    if (record.sql !== undefined) walk(record.sql);
    if (typeof record.name === "string") parts.push(record.name);
    if (Array.isArray(record.queryChunks)) {
      for (const chunk of record.queryChunks) walk(chunk);
    }
  };

  walk(value);
  return parts.join(" ");
}

describe("conversationRouter numberStats", () => {
  let mockDb: any;
  let mockCtx: any;
  let groupByResult: unknown[] = [];
  let groupByArgs: unknown[] = [];
  let selectArgs: Record<string, unknown> = {};

  beforeEach(() => {
    groupByResult = [];
    groupByArgs = [];
    selectArgs = {};
    mockDb = {
      select: mock((selection: Record<string, unknown>) => {
        selectArgs = selection;
        return {
          from: mock().mockReturnThis(),
          innerJoin: mock().mockReturnThis(),
          where: mock().mockReturnThis(),
          groupBy: mock(async (...args: unknown[]) => {
            groupByArgs = args;
            return groupByResult;
          }),
        };
      }),
    };

    mockCtx = {
      db: mockDb,
      auth: {
        userId: "user_123",
        orgId: "org_123",
      },
      orgId: "org_123",
      user: {
        primaryEmailAddress: {
          emailAddress: "test@example.com",
        },
      },
    };
  });

  it("returns min, max, average and affixes per field id", async () => {
    groupByResult = [
      {
        fieldId: "field_1",
        fieldName: "Budget",
        count: "3",
        min: "100",
        max: "300",
        average: "200.333333",
        prefix: "₹",
        suffix: null,
      },
      {
        fieldId: "field_2",
        fieldName: "Budget",
        count: 2,
        min: "1.5",
        max: "2.5",
        average: "2",
        prefix: null,
        suffix: "yrs",
      },
    ];

    const caller = conversationRouter.createCaller(mockCtx);
    const result = await caller.numberStats({ formId: "form_123" });

    expect(result).toEqual([
      {
        fieldId: "field_1",
        fieldName: "Budget",
        count: 3,
        min: 100,
        max: 300,
        average: 200.33,
        prefix: "₹",
        suffix: null,
      },
      {
        fieldId: "field_2",
        fieldName: "Budget",
        count: 2,
        min: 1.5,
        max: 2.5,
        average: 2,
        prefix: null,
        suffix: "yrs",
      },
    ]);
    // Same-named fields stay separate because they have different field ids.
    expect(result).toHaveLength(2);
  });

  it("groups by field id only and takes latest snapshot metadata", async () => {
    groupByResult = [
      {
        fieldId: "field_renamed",
        fieldName: "Age in years",
        count: "2",
        min: "18",
        max: "40",
        average: "29",
        prefix: "₹",
        suffix: "yrs",
      },
    ];

    const caller = conversationRouter.createCaller(mockCtx);
    const result = await caller.numberStats({ formId: "form_123" });

    expect(result).toEqual([
      {
        fieldId: "field_renamed",
        fieldName: "Age in years",
        count: 2,
        min: 18,
        max: 40,
        average: 29,
        prefix: "₹",
        suffix: "yrs",
      },
    ]);

    expect(groupByArgs).toHaveLength(1);
    expect(collectSqlParts(groupByArgs[0])).toContain("resp->>'id'");
    expect(collectSqlParts(groupByArgs[0])).not.toContain("fieldName");

    const fieldNameSql = collectSqlParts(selectArgs.fieldName);
    expect(fieldNameSql).toContain("array_agg");
    expect(fieldNameSql).toContain("ORDER BY");
    expect(fieldNameSql).toContain("createdAt");

    for (const key of ["prefix", "suffix"] as const) {
      const sqlText = collectSqlParts(selectArgs[key]);
      expect(sqlText).toContain("array_agg");
      expect(sqlText).toContain("ORDER BY");
      expect(sqlText).toContain("createdAt");
      expect(sqlText).not.toContain("max(");
    }
  });

  it("skips non-finite aggregate rows", async () => {
    groupByResult = [
      {
        fieldId: "field_bad",
        fieldName: "Broken",
        count: 1,
        min: "NaN",
        max: "1",
        average: "NaN",
        prefix: null,
        suffix: null,
      },
      {
        fieldId: "field_good",
        fieldName: "Age",
        count: 1,
        min: "25",
        max: "25",
        average: "25",
        prefix: null,
        suffix: null,
      },
    ];

    const caller = conversationRouter.createCaller(mockCtx);
    const result = await caller.numberStats({ formId: "form_123" });

    expect(result).toHaveLength(1);
    expect(result[0]?.fieldId).toBe("field_good");
  });
});

describe("number exports", () => {
  it("leaves canonical numeric answers unchanged in exports", () => {
    expect(formatFieldValueForExport("1250", "number")).toBe("1250");
    expect(formatFieldValueForExport("-12.5", "number")).toBe("-12.5");
  });

  it("sends the canonical value without affixes in webhooks", () => {
    const payload = buildResponseCompletedPayload({
      conversation: {
        id: "conversation_1",
        formId: "form_1",
        formFieldResponses: [
          {
            id: "field_1",
            fieldName: "Budget",
            fieldValue: "1250",
            fieldConfiguration: {
              inputType: "number",
              inputConfiguration: {
                prefix: "₹",
                suffix: " / mo",
                allowDecimals: false,
                showSlider: false,
              },
            },
          },
        ],
        metaData: {},
        finishedAt: new Date("2026-01-01T10:00:00.000Z"),
        createdAt: new Date("2026-01-01T09:55:00.000Z"),
        channelType: null,
      } as never,
      formName: "Number form",
    });

    expect(payload.data.fields[0]?.fieldValue).toBe("1250");
    expect(payload.data.fields[0]?.inputType).toBe("number");
  });
});
