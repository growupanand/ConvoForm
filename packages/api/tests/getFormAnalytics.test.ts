import { describe, expect, it, mock } from "bun:test";
import { sql } from "@convoform/db";
import { PgDialect } from "drizzle-orm/pg-core";
import { conversationRouter } from "../src/router/conversation";

describe("conversation.formAnalytics", () => {
  it("does not read responses of a form outside the organization", async () => {
    const select = mock();
    const caller = conversationRouter.createCaller({
      db: {
        query: { form: { findFirst: mock(async () => undefined) } },
        select,
      },
      auth: { userId: "user_123", orgId: "org_123" },
      orgId: "org_123",
      user: { primaryEmailAddress: { emailAddress: "test@example.com" } },
    } as any);

    await expect(
      caller.formAnalytics({ formId: "form_of_another_org" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      caller.questionAnswers({
        formId: "form_of_another_org",
        questionId: "question_1",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(select).not.toHaveBeenCalled();
  });

  it("reads one question without transcripts, limited to the organization", async () => {
    let selection: Record<string, any> = {};
    let where: any;
    const query = {
      from: () => query,
      where: (condition: unknown) => {
        where = condition;
        return query;
      },
      orderBy: async () => [],
    };
    const caller = conversationRouter.createCaller({
      db: {
        query: {
          form: { findFirst: mock(async () => ({ id: "form_1" })) },
          formVersion: {
            findFirst: mock(async () => ({ snapshot: { formFields: [] } })),
          },
        },
        select: (columns: Record<string, any>) => {
          selection = columns;
          return query;
        },
      },
      auth: { userId: "user_123", orgId: "org_123" },
      orgId: "org_123",
      user: { primaryEmailAddress: { emailAddress: "test@example.com" } },
    } as any);

    await caller.questionAnswers({ formId: "form_1", questionId: "q_1" });

    const dialect = new PgDialect();
    const selected = Object.values(selection)
      .map((column) => dialect.sqlToQuery(sql`${column}`).sql)
      .join(" ");
    const condition = dialect.sqlToQuery(where);

    expect(selected).not.toContain("transcript");
    expect(condition.params).toEqual(
      expect.arrayContaining(["form_1", "org_123"]),
    );
    expect(condition.sql).toContain("isOwnerPreview");
  });
});
