import { describe, expect, it, mock } from "bun:test";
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
});
