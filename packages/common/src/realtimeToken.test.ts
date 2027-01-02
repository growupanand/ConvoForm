import { describe, expect, it } from "bun:test";
import { createConversationToken } from "./conversationToken";
import { createRealtimeToken, verifyRealtimeToken } from "./realtimeToken";

const secret = "test-secret";

describe("realtime token", () => {
  it("returns only what was granted", async () => {
    const grant = { role: "formViewer", formId: "form_1" } as const;
    const token = await createRealtimeToken(grant, secret);

    expect(await verifyRealtimeToken(token, secret)).toEqual(grant);
    expect(await verifyRealtimeToken(token, "other")).toBeNull();
    expect(await verifyRealtimeToken(undefined, secret)).toBeNull();
    expect(await verifyRealtimeToken(token, "")).toBeNull();
  });

  it("expires viewer tokens after ten minutes", async () => {
    const token = await createRealtimeToken(
      { role: "conversationViewer", conversationId: "conv_1" },
      secret,
      1_000,
    );

    expect(await verifyRealtimeToken(token, secret, 1_599)).not.toBeNull();
    expect(await verifyRealtimeToken(token, secret, 1_600)).toBeNull();
  });

  it("does not accept a conversation token", async () => {
    const token = await createConversationToken(
      { conversationId: "conv_1", formId: "form_1", organizationId: "org_1" },
      { secret },
    );

    expect(await verifyRealtimeToken(token, secret)).toBeNull();
  });
});
