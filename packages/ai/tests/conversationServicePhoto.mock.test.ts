import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type { CoreConversation } from "@convoform/db/src/schema";
import { ConversationManager } from "../src/managers/conversationManager";
import { buildCollectedFieldsContextPrompt } from "../src/prompts/promptHelpers";
import { ConversationService } from "../src/services/conversationService";

const PHOTO_FIELD_ID = "field_photo_1";
const FILE_ID = "photo_file_123";
const ORIGINAL_APP_URL = process.env.NEXT_PUBLIC_APP_URL;

function createConversation(
  overrides: Partial<CoreConversation> = {},
): CoreConversation {
  return {
    id: "conv_photo_test",
    name: "Photo test",
    transcript: [],
    formFieldResponses: [
      {
        id: PHOTO_FIELD_ID,
        fieldName: "ID photo",
        fieldDescription: "Take a clear photo of your ID",
        fieldConfiguration: {
          inputType: "photo",
          inputConfiguration: {
            source: "both",
            camera: "choice",
          },
        },
        fieldValue: null,
      },
    ],
    formOverview: "Photo form",
    formId: "form_photo_test",
    organizationId: "org_photo_test",
    finishedAt: null,
    isInProgress: true,
    metaData: {},
    currentFieldId: PHOTO_FIELD_ID,
    createdAt: new Date(),
    updatedAt: new Date(),
    channelType: null,
    channelSenderId: null,
    form: {
      id: "form_photo_test",
      name: "Photo form",
      overview: "Photo form",
      welcomeScreenTitle: "Welcome",
      welcomeScreenMessage: "Please share a photo",
      welcomeScreenCTALabel: "Start",
      isPublished: true,
      organizationId: "org_photo_test",
      createdAt: new Date(),
      updatedAt: new Date(),
      publishedAt: null,
      showOrganizationName: false,
      showOrganizationLogo: false,
      showCustomEndScreenMessage: false,
      customEndScreenMessage: null,
      formFieldsOrders: [PHOTO_FIELD_ID],
      endScreenCTAUrl: null,
      endScreenCTALabel: null,
      answerCheckProvider: "none",
    },
    ...overrides,
  } as CoreConversation;
}

async function consumeTextDeltas(stream: AsyncIterable<unknown>) {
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

describe("ConversationService photo answers", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_APP_URL = "https://example.com";
  });

  afterEach(() => {
    if (ORIGINAL_APP_URL === undefined) {
      process.env.NEXT_PUBLIC_APP_URL = undefined;
    } else {
      process.env.NEXT_PUBLIC_APP_URL = ORIGINAL_APP_URL;
    }
  });

  it("accepts a photo file id that the validator owns, without AI", async () => {
    const conversation = createConversation();
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(
      manager,
      "stream_photo_ok",
      undefined,
      {
        validatePhotoAnswer: async (input) => {
          expect(input).toEqual({
            conversationId: "conv_photo_test",
            organizationId: "org_photo_test",
            fieldId: PHOTO_FIELD_ID,
            fileId: FILE_ID,
          });
          return { valid: true };
        },
      },
    );

    const stream = await service.process(FILE_ID, PHOTO_FIELD_ID);
    await consumeTextDeltas(stream);

    const updated = manager.getConversation();
    expect(updated.formFieldResponses[0]?.fieldValue).toBe(FILE_ID);
    expect(updated.finishedAt).not.toBeNull();
    expect(updated.isInProgress).toBe(false);
  });

  it("rejects a photo file id that does not belong to the conversation", async () => {
    const conversation = createConversation();
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(
      manager,
      "stream_photo_bad",
      undefined,
      {
        validatePhotoAnswer: async () => ({
          valid: false,
          error:
            "That photo could not be accepted. Please choose the photo again.",
        }),
      },
    );

    const stream = await service.process("someone_elses_file", PHOTO_FIELD_ID);
    const text = await consumeTextDeltas(stream);

    const updated = manager.getConversation();
    expect(updated.formFieldResponses[0]?.fieldValue).toBeNull();
    expect(updated.finishedAt).toBeNull();
    expect(text).toContain("That photo could not be accepted");
  });

  it("fails closed when no photo validator is injected", async () => {
    const conversation = createConversation();
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(manager, "stream_photo_missing");

    const stream = await service.process(FILE_ID, PHOTO_FIELD_ID);
    await consumeTextDeltas(stream);

    const updated = manager.getConversation();
    expect(updated.formFieldResponses[0]?.fieldValue).toBeNull();
    expect(updated.finishedAt).toBeNull();
  });

  it("sends channel respondents a fixed web-form message", async () => {
    const conversation = createConversation({ channelType: "telegram" });
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(manager, "stream_photo_channel");

    const stream = await service.initialize();
    const text = await consumeTextDeltas(stream);

    expect(text).toContain("This question needs a photo");
    expect(text).toContain("https://example.com/view/form_photo_test");

    const updated = manager.getConversation();
    expect(updated.transcript.at(-1)?.content).toBe(text);
  });

  it("resends the channel message when the respondent types back", async () => {
    const conversation = createConversation({ channelType: "telegram" });
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(
      manager,
      "stream_photo_channel_2",
      undefined,
      {
        validatePhotoAnswer: async () => ({ valid: false }),
      },
    );

    const stream = await service.process("here is my photo", PHOTO_FIELD_ID);
    const text = await consumeTextDeltas(stream);

    expect(text).toContain("This question needs a photo");
    expect(text).toContain("https://example.com/view/form_photo_test");
  });

  it("never sends the photo file id to prompts", () => {
    const prompt = buildCollectedFieldsContextPrompt([
      {
        id: PHOTO_FIELD_ID,
        fieldName: "ID photo",
        fieldDescription: "Take a clear photo of your ID",
        fieldConfiguration: {
          inputType: "photo",
          inputConfiguration: {
            source: "both",
            camera: "choice",
          },
        },
        fieldValue: FILE_ID,
      },
    ]);

    expect(prompt).toContain("[photo submitted]");
    expect(prompt).not.toContain(FILE_ID);
  });

  it("formats the channel copy in the form language", async () => {
    const conversation = createConversation({
      channelType: "telegram",
      metaData: { language: "hi" },
    });
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(manager, "stream_photo_channel_hi");

    const stream = await service.initialize();
    const text = await consumeTextDeltas(stream);

    expect(text).toContain("इस सवाल के लिए फ़ोटो चाहिए");
    expect(text).toContain("https://example.com/view/form_photo_test");
  });
});
