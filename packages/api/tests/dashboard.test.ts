import { describe, expect, it, mock } from "bun:test";
import { PgDialect } from "drizzle-orm/pg-core";
import { buildDashboard } from "../src/lib/dashboard";
import type { DashboardConversation } from "../src/lib/dashboard";
import { metricsRouter } from "../src/router/metrics";

const now = new Date("2026-12-31T12:00:00.000Z").getTime();
const DAY_MS = 24 * 60 * 60 * 1000;

function createConversation(
  daysAgo: number,
  overrides: Partial<DashboardConversation> & { finishedAfterMs?: number } = {},
): DashboardConversation {
  const { finishedAfterMs, ...rest } = overrides;
  const createdAt = rest.createdAt ?? new Date(now - daysAgo * DAY_MS);
  return {
    formId: "form_1",
    formName: "Form 1",
    createdAt,
    updatedAt: createdAt,
    finishedAt:
      finishedAfterMs === undefined
        ? null
        : new Date(createdAt.getTime() + finishedAfterMs),
    isInProgress: false,
    channelType: null,
    ...rest,
  };
}

function build(
  conversations: DashboardConversation[],
  overrides: Partial<Parameters<typeof buildDashboard>[0]> = {},
) {
  return buildDashboard({
    conversations,
    forms: [],
    setup: { hasPublishedForm: true, lastResponseAt: null },
    range: 30,
    timeZone: "UTC",
    now,
    ...overrides,
  });
}

const repeat = (
  times: number,
  create: (index: number) => DashboardConversation,
) => Array.from({ length: times }, (_, index) => create(index));

describe("buildDashboard", () => {
  it("separates the current period from the one before it", () => {
    const dashboard = build([
      createConversation(0),
      createConversation(29),
      createConversation(30),
      createConversation(59),
      createConversation(60),
    ]);

    expect(dashboard.current.startedCount).toBe(2);
    expect(dashboard.previous.startedCount).toBe(2);
  });

  it("counts finished people and the median finish time", () => {
    const { current } = build([
      createConversation(1, { finishedAfterMs: 10_000 }),
      createConversation(1, { finishedAfterMs: 20_000 }),
      createConversation(1, { finishedAfterMs: 900_000 }),
      createConversation(1),
      createConversation(1),
    ]);

    expect(current).toEqual({
      startedCount: 5,
      finishedCount: 3,
      medianFinishTimeMs: 20_000,
    });
  });

  it("shows people who are filling in a form as live only", () => {
    const dashboard = build([
      createConversation(0, { isInProgress: true }),
      createConversation(1, { isInProgress: true }),
      createConversation(20, { isInProgress: true }),
    ]);

    expect(dashboard.liveCount).toBe(1);
    expect(dashboard.current.startedCount).toBe(2);
  });

  it.each([30, 90] as const)(
    "has buckets without gaps that add up to the %i day total",
    (range) => {
      const dashboard = build(
        repeat(range, (index) =>
          createConversation(index, {
            finishedAfterMs: index % 3 === 0 ? 1000 : undefined,
          }),
        ),
        { range },
      );
      const { buckets } = dashboard;
      const total = buckets.reduce(
        (sum, { startedCount }) => sum + startedCount,
        0,
      );

      expect(buckets).toHaveLength(range === 30 ? 30 : 13);
      expect(total).toBe(range);
      expect(buckets.at(-1)?.to).toBe("2026-12-31");
      for (const [index, bucket] of buckets.entries()) {
        const next = buckets[index + 1];
        if (!next) continue;
        expect(Date.parse(next.from) - Date.parse(bucket.to)).toBe(DAY_MS);
      }
    },
  );

  it("puts a response on the viewer's calendar day", () => {
    const conversations = [
      createConversation(0, { createdAt: new Date("2026-12-30T20:00:00Z") }),
    ];
    const getDay = (timeZone: string) =>
      build(conversations, { timeZone }).buckets.find(
        ({ startedCount }) => startedCount === 1,
      )?.from;

    expect(getDay("UTC")).toBe("2026-12-30");
    expect(getDay("Asia/Kolkata")).toBe("2026-12-31");
    expect(getDay("Not/AZone")).toBe("2026-12-30");
  });

  it("counts each form, most started first", () => {
    const { formTotals } = build([
      createConversation(9, { formId: "form_2" }),
      createConversation(5),
      createConversation(2, { finishedAfterMs: 1000 }),
      createConversation(40, { formId: "form_3" }),
    ]);

    expect(formTotals).toEqual([
      {
        formId: "form_1",
        startedCount: 2,
        finishedCount: 1,
        lastStartedAt: new Date(now - 2 * DAY_MS),
      },
      {
        formId: "form_2",
        startedCount: 1,
        finishedCount: 0,
        lastStartedAt: new Date(now - 9 * DAY_MS),
      },
    ]);
  });

  it("gives the same forms a color in both ranges", () => {
    const conversations = [
      ...repeat(6, () => createConversation(80, { formId: "old" })),
      ...[5, 4, 3, 2].flatMap((size) =>
        repeat(size, () => createConversation(1, { formId: `form_${size}` })),
      ),
    ];
    const month = build(conversations);
    const quarter = build(conversations, { range: 90 });

    expect(month.chartFormIds).toEqual(["old", "form_5", "form_4", "form_3"]);
    expect(quarter.chartFormIds).toEqual(month.chartFormIds);
    expect(month.buckets.at(-2)).toMatchObject({
      startedCount: 14,
      startedByForm: { form_5: 5, form_4: 4, form_3: 3 },
    });
  });
});

describe("metrics.getDashboard", () => {
  it("limits every query to the organization and reads no answers", async () => {
    const dialect = new PgDialect();
    const conditions: any[] = [];
    const selections: string[] = [];
    const createQuery = () => {
      const query: any = {
        from: () => query,
        innerJoin: () => query,
        groupBy: () => query,
        limit: () => query,
        where: (condition: any) => {
          conditions.push(dialect.sqlToQuery(condition));
          return query;
        },
        // biome-ignore lint/suspicious/noThenProperty: Drizzle queries are thenable
        then: (resolve: any) => Promise.resolve([]).then(resolve),
      };
      return query;
    };
    const findFirst = mock(async () => undefined);
    const caller = metricsRouter.createCaller({
      db: {
        select: (columns: Record<string, unknown>) => {
          selections.push(...Object.keys(columns));
          return createQuery();
        },
        query: { conversation: { findFirst } },
      },
      auth: { userId: "user_123", orgId: "org_123" },
      orgId: "org_123",
      user: { primaryEmailAddress: { emailAddress: "test@example.com" } },
    } as any);

    const dashboard = await caller.getDashboard({
      range: 30,
      timeZone: "Asia/Kolkata",
    });

    expect(dashboard.setup).toEqual({
      hasPublishedForm: false,
      lastResponseAt: null,
    });
    expect(conditions).toHaveLength(3);
    for (const { params } of conditions) {
      expect(params).toContain("org_123");
    }
    expect(selections).not.toContain("transcript");
    expect(selections).not.toContain("formFieldResponses");
  });
});
