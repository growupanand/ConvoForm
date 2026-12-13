import { describe, expect, it } from "bun:test";
import type { CoreConversation } from "@convoform/db/src/schema";
import { ConversationManager } from "../src/managers/conversationManager";
import { ConversationService } from "../src/services/conversationService";

const FIELD_ID = "field_group";

function createConversation(): CoreConversation {
  return {
    id: "conv_language",
    name: "Language switch",
    transcript: [
      {
        role: "assistant",
        content: "Add between 1 and 2 entries. Reply with Name, Email.",
      },
    ],
    formFieldResponses: [
      {
        id: FIELD_ID,
        fieldName: "Referrals",
        fieldDescription: "People you refer",
        fieldValue: null,
        fieldConfiguration: {
          inputType: "repeatableGroup",
          inputConfiguration: {
            childFields: [
              { name: "Name", inputType: "text" },
              { name: "Email", inputType: "email" },
            ],
            minEntries: 1,
            maxEntries: 2,
          },
        },
      },
    ],
    formOverview: "A referral form",
    formId: "form_language",
    organizationId: "org_1",
    finishedAt: null,
    isInProgress: true,
    metaData: { language: "en" },
    currentFieldId: FIELD_ID,
    createdAt: new Date(),
    updatedAt: new Date(),
    channelType: null,
    channelSenderId: null,
    form: {
      id: "form_language",
      name: "Referral form",
      overview: "A referral form",
      welcomeScreenTitle: "Welcome",
      welcomeScreenMessage: "Refer people",
      welcomeScreenCTALabel: "Start",
      isPublished: true,
      organizationId: "org_1",
      createdAt: new Date(),
      updatedAt: new Date(),
      publishedAt: null,
      userId: "user_1",
      isAIGenerated: false,
      showOrganizationName: false,
      organizationName: null,
      showOrganizationLogo: false,
      organizationLogoUrl: null,
      showCustomEndScreenMessage: false,
      customEndScreenMessage: null,
      formFieldsOrders: [FIELD_ID],
      endScreenCTAUrl: null,
      endScreenCTALabel: null,
      googleFormId: null,
      hiddenFields: [],
      answerCheckProvider: "none",
      labelSettings: { categoriesEnabled: false, categories: [] },
      defaultLanguage: "en",
      enabledLanguages: ["hi"],
      translations: {
        hi: {
          form: {},
          fields: {
            [FIELD_ID]: {
              fieldName: "रेफ़रल",
              fieldDescription: "जिन्हें आप रेफ़र करते हैं",
              childFields: { Name: "नाम", Email: "ईमेल" },
            },
          },
          sources: {},
        },
      },
    },
  } as unknown as CoreConversation;
}

async function consumeText(stream: AsyncIterable<unknown>) {
  let text = "";
  for await (const chunk of stream) {
    if (
      typeof chunk === "object" &&
      chunk !== null &&
      "type" in chunk &&
      (chunk as { type: string }).type === "text-delta" &&
      "delta" in chunk
    ) {
      text += (chunk as { delta: string }).delta;
    }
  }
  return text;
}

describe("ConversationService language switch", () => {
  it("re-asks a fixed-text field without advancing or duplicating history", async () => {
    const conversation = createConversation();
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(manager, "stream_language");
    const transcriptLength = conversation.transcript.length;

    const stream = await service.switchLanguage("hi");
    const text = await consumeText(stream);
    const updated = manager.getConversation();

    expect(text).toContain("नाम, ईमेल");
    expect(updated.currentFieldId).toBe(FIELD_ID);
    expect(updated.metaData.language).toBe("hi");
    expect(updated.transcript).toHaveLength(transcriptLength);
    expect(updated.transcript[0]?.content).toBe(text);
    expect(updated.transcript.some((entry) => entry.role === "user")).toBe(
      false,
    );
  });

  it("is a no-op for the current language", async () => {
    const conversation = createConversation();
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(manager, "stream_same_language");
    const original = structuredClone(conversation.transcript);

    const stream = await service.switchLanguage("en");
    const text = await consumeText(stream);

    expect(text).toBe("");
    expect(manager.getConversation().transcript).toEqual(original);
  });
});
