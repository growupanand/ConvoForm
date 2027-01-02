import { describe, expect, it } from "bun:test";
import { ConversationAccessError } from "@convoform/api/src/actions/conversation/getTrustedConversationForRespondent";
import { sendErrorResponse } from "./errorHandlers";

describe("sendErrorResponse", () => {
  it("does not return internal error messages", async () => {
    const response = sendErrorResponse(
      new Error('Failed query: select "email" from "User"\nparams: 1'),
    );

    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("query");
  });

  it("returns messages written for the caller", async () => {
    const response = sendErrorResponse(
      new ConversationAccessError("Conversation not found", 404),
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      nonFieldError: "Conversation not found",
    });
  });
});
