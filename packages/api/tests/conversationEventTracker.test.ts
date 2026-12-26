import { beforeEach, describe, expect, it, mock } from "bun:test";
import {
  createConversationEventTracker,
  trackConversationAbandoned,
} from "../src/actions/conversation/conversationEventTracker";
import { mergeConversationMetaDataForPatch } from "../src/actions/conversation/mergeConversationMetaDataForPatch";

const trackMock = mock(async (..._args: any[]) => undefined);
const analyticsClient = { track: trackMock as any };

const conversation = {
  id: "conv_1",
  formId: "form_1",
  formVersionId: "version_1",
  organizationId: "org_1",
  channelType: "telegram",
  metaData: { trackingParams: { email: "person@example.com" } },
};

describe("createConversationEventTracker", () => {
  beforeEach(() => {
    trackMock.mockClear();
  });

  it("adds the shared properties and only the names of hidden fields", async () => {
    const tracker = createConversationEventTracker(
      conversation,
      analyticsClient,
    );
    tracker.track("formField:reach", { fieldId: "field_1" });
    await tracker.settle();

    expect(trackMock).toHaveBeenCalledWith("formField:reach", {
      distinctId: "conv_1",
      groups: { organization: "org_1" },
      properties: {
        fieldId: "field_1",
        conversationId: "conv_1",
        formId: "form_1",
        formVersionId: "version_1",
        organizationId: "org_1",
        channel: "telegram",
        hiddenFieldNames: ["email"],
        isOwnerPreview: false,
        isUserEmployee: false,
      },
    });
    expect(JSON.stringify(trackMock.mock.calls)).not.toContain(
      "person@example.com",
    );
  });

  it("does not create a person when the conversation could not start", async () => {
    const tracker = createConversationEventTracker(
      { id: null, formId: "form_1" },
      analyticsClient,
    );
    tracker.track("conversation:failed", { stage: "start" });
    await tracker.settle();

    const [, details] = trackMock.mock.calls[0] as any;
    expect(details.distinctId).toMatch(/^[0-9a-f-]{36}$/);
    expect(details.properties.conversationId).toBeNull();
    expect(details.properties.$process_person_profile).toBe(false);
  });

  it("never throws and stops waiting for a slow provider", async () => {
    trackMock.mockRejectedValueOnce(new Error("offline"));
    trackMock.mockImplementationOnce(() => new Promise(() => undefined));
    const tracker = createConversationEventTracker(
      conversation,
      analyticsClient,
    );

    tracker.track("formField:reach", {});
    tracker.track("formField:reach", {});
    await tracker.settle(20);

    expect(trackMock).toHaveBeenCalledTimes(2);
  });
});

describe("trackConversationAbandoned", () => {
  const openConversation = {
    ...conversation,
    finishedAt: null as Date | null,
    createdAt: new Date(Date.now() - 60_000),
    currentFieldId: "field_2",
    formFieldResponses: [
      {
        id: "field_1",
        fieldValue: "secret answer",
        fieldConfiguration: { inputType: "text" },
      },
      {
        id: "field_2",
        fieldValue: null,
        fieldConfiguration: { inputType: "rating" },
      },
    ],
  } as any;

  beforeEach(() => {
    trackMock.mockClear();
  });

  it("reports the last field a respondent reached", async () => {
    await trackConversationAbandoned(openConversation, analyticsClient);

    expect(trackMock).toHaveBeenCalledWith(
      "conversation:abandon",
      expect.objectContaining({
        distinctId: "conv_1",
        properties: expect.objectContaining({
          lastFieldId: "field_2",
          lastFieldType: "rating",
          lastFieldIndex: 1,
          answeredFieldsCount: 1,
          totalFields: 2,
          durationSeconds: 60,
        }),
      }),
    );
    expect(JSON.stringify(trackMock.mock.calls)).not.toContain("secret answer");
  });

  it("ignores finished conversations", async () => {
    await trackConversationAbandoned(
      { ...openConversation, finishedAt: new Date() },
      analyticsClient,
    );
    expect(trackMock).not.toHaveBeenCalled();
  });
});

describe("mergeConversationMetaDataForPatch", () => {
  it("keeps the employee flag when a patch omits it", () => {
    expect(
      mergeConversationMetaDataForPatch({}, { isUserEmployee: true }),
    ).toEqual({ isUserEmployee: true });
  });
});
