import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type { CoreConversation } from "@convoform/db/src/schema";
import { ConversationManager } from "../src/managers/conversationManager";
import { buildCollectedFieldsContextPrompt } from "../src/prompts/promptHelpers";
import { ConversationService } from "../src/services/conversationService";

const VIDEO_FIELD_ID = "field_video_1";
const FILE_ID = "video_file_123";
const ORIGINAL_APP_URL = process.env.NEXT_PUBLIC_APP_URL;

function createConversation(
  overrides: Partial<CoreConversation> = {},
): CoreConversation {
  return {
    id: "conv_video_test",
    name: "Video test",
    transcript: [],
    formFieldResponses: [
      {
        id: VIDEO_FIELD_ID,
        fieldName: "Intro video",
        fieldDescription: "Record a short introduction",
        fieldConfiguration: {
          inputType: "video",
          inputConfiguration: {
            maxDurationSeconds: 60,
            camera: "choice",
            allowGalleryUpload: false,
            quality: "standard",
          },
        },
        fieldValue: null,
      },
    ],
    formOverview: "Video form",
    formId: "form_video_test",
    organizationId: "org_video_test",
    finishedAt: null,
    isInProgress: true,
    metaData: {},
    currentFieldId: VIDEO_FIELD_ID,
    createdAt: new Date(),
    updatedAt: new Date(),
    channelType: null,
    channelSenderId: null,
    form: {
      id: "form_video_test",
      name: "Video form",
      overview: "Video form",
      welcomeScreenTitle: "Welcome",
      welcomeScreenMessage: "Please share a video",
      welcomeScreenCTALabel: "Start",
      isPublished: true,
      organizationId: "org_video_test",
      createdAt: new Date(),
      updatedAt: new Date(),
      publishedAt: null,
      showOrganizationName: false,
      showOrganizationLogo: false,
      showCustomEndScreenMessage: false,
      customEndScreenMessage: null,
      formFieldsOrders: [VIDEO_FIELD_ID],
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

describe("ConversationService video answers", () => {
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

  it("accepts a video file id that the validator owns, without AI", async () => {
    const conversation = createConversation();
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(
      manager,
      "stream_video_ok",
      undefined,
      {
        validateVideoAnswer: async (input) => {
          expect(input).toEqual({
            conversationId: "conv_video_test",
            organizationId: "org_video_test",
            fieldId: VIDEO_FIELD_ID,
            fileId: FILE_ID,
          });
          return { valid: true };
        },
      },
    );

    const stream = await service.process(FILE_ID, VIDEO_FIELD_ID);
    await consumeTextDeltas(stream);

    const updated = manager.getConversation();
    expect(updated.formFieldResponses[0]?.fieldValue).toBe(FILE_ID);
    expect(updated.finishedAt).not.toBeNull();
    expect(updated.isInProgress).toBe(false);
  });

  it("rejects a file id that does not belong to the conversation", async () => {
    const conversation = createConversation();
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(
      manager,
      "stream_video_bad",
      undefined,
      {
        validateVideoAnswer: async () => ({
          valid: false,
          error:
            "That video could not be accepted. Please record the video again.",
        }),
      },
    );

    const stream = await service.process("someone_elses_file", VIDEO_FIELD_ID);
    const text = await consumeTextDeltas(stream);

    const updated = manager.getConversation();
    expect(updated.formFieldResponses[0]?.fieldValue).toBeNull();
    expect(updated.finishedAt).toBeNull();
    expect(text).toContain("That video could not be accepted");
  });

  it("sends channel respondents a fixed web-form message", async () => {
    const conversation = createConversation({ channelType: "telegram" });
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(manager, "stream_video_channel");

    const stream = await service.initialize();
    const text = await consumeTextDeltas(stream);

    expect(text).toContain("This question needs a video");
    expect(text).toContain("https://example.com/view/form_video_test");

    const updated = manager.getConversation();
    expect(updated.transcript.at(-1)?.content).toBe(text);
  });

  it("resends the channel message when the respondent types back", async () => {
    const conversation = createConversation({ channelType: "telegram" });
    const manager = new ConversationManager({ conversation });
    const service = new ConversationService(
      manager,
      "stream_video_channel_2",
      undefined,
      {
        validateVideoAnswer: async () => ({ valid: false }),
      },
    );

    const stream = await service.process("here is my video", VIDEO_FIELD_ID);
    const text = await consumeTextDeltas(stream);

    expect(text).toContain("This question needs a video");
    expect(text).toContain("https://example.com/view/form_video_test");
  });

  it("never sends the video file id to prompts", () => {
    const prompt = buildCollectedFieldsContextPrompt([
      {
        id: VIDEO_FIELD_ID,
        fieldName: "Intro video",
        fieldDescription: "Record a short introduction",
        fieldConfiguration: {
          inputType: "video",
          inputConfiguration: {
            maxDurationSeconds: 60,
            camera: "choice",
            allowGalleryUpload: false,
            quality: "standard",
          },
        },
        fieldValue: FILE_ID,
      },
    ]);

    expect(prompt).toContain("[video recorded]");
    expect(prompt).not.toContain(FILE_ID);
  });
});
