import { describe, expect, it } from "bun:test";
import type { CoreConversation } from "@convoform/db/src/schema";
import { ConversationManager } from "../src/managers/conversationManager";
import { ConversationService } from "../src/services/conversationService";

function getEndMessage(input: {
  message: string;
  trackingParams?: Record<string, string>;
  language?: string;
}) {
  const conversation = {
    id: "conv_end",
    organizationId: "org_1",
    transcript: [],
    formFieldResponses: [],
    metaData: {
      language: input.language ?? "en",
      trackingParams: input.trackingParams,
    },
    form: {
      id: "form_end",
      welcomeScreenTitle: "Welcome",
      welcomeScreenMessage: "Hi",
      welcomeScreenCTALabel: "Start",
      showCustomEndScreenMessage: true,
      customEndScreenMessage: input.message,
      hiddenFields: ["city"],
      defaultLanguage: "en",
      enabledLanguages: ["hi"],
      translations: {
        hi: {
          form: { customEndScreenMessage: "{{city|शहर}} में मिलते हैं" },
          fields: {},
          sources: {},
        },
      },
    },
  } as unknown as CoreConversation;

  const service = new ConversationService(
    new ConversationManager({ conversation }),
    "stream_end",
  );
  // Private, but it is exactly what is saved to the transcript.
  return (service as unknown as { endMessage: string }).endMessage;
}

describe("ConversationService end message", () => {
  it("fills hidden field placeholders from the conversation's link", () => {
    expect(
      getEndMessage({
        message: "See you in {{city|town}}",
        trackingParams: { city: "Pune" },
      }),
    ).toBe("See you in Pune");
  });

  it("uses fallbacks when the conversation has no link values", () => {
    expect(getEndMessage({ message: "See you in {{city|town}}" })).toBe(
      "See you in town",
    );
  });

  it("fills the translated message", () => {
    expect(
      getEndMessage({
        message: "See you in {{city|town}}",
        language: "hi",
        trackingParams: { city: "Pune" },
      }),
    ).toBe("Pune में मिलते हैं");
  });

  it("uses the default message when nothing is left to show", () => {
    expect(getEndMessage({ message: "{{city}}" })).toBe(
      "Form completed successfully!",
    );
  });
});
