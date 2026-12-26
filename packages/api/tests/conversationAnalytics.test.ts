import { describe, expect, it } from "bun:test";
import { buildConversationAnalyticsTrackPayload } from "../src/actions/conversation/conversationAnalytics";

describe("buildConversationAnalyticsTrackPayload", () => {
  it("uses conversation id as distinctId and omits answer payloads", () => {
    const payload = buildConversationAnalyticsTrackPayload({
      id: "conv_abc",
      formId: "form_1",
      organizationId: "org_1",
      isInProgress: true,
      formVersionId: "version_1",
      channelType: null,
      createdAt: new Date("2026-01-01T10:00:00Z"),
      finishedAt: new Date("2026-01-01T10:01:30Z"),
      metaData: {
        isOwnerPreview: true,
        trackingParams: { phone: "+911234567890", crm_id: "secret-crm" },
      },
      formFieldResponses: [
        { fieldValue: "yes" },
        { fieldValue: null },
        { fieldValue: "" },
      ],
      transcript: [{ role: "user", content: "secret answer text" }],
    });

    expect(payload.distinctId).toBe("conv_abc");
    expect(payload.groups).toEqual({ organization: "org_1" });
    expect(payload.properties).toEqual({
      conversationId: "conv_abc",
      formId: "form_1",
      organizationId: "org_1",
      isInProgress: true,
      formVersionId: "version_1",
      channel: "web",
      hiddenFieldNames: ["crm_id", "phone"],
      isUserEmployee: false,
      durationSeconds: 90,
      finishedAt: new Date("2026-01-01T10:01:30Z"),
      answeredFieldsCount: 1,
      totalFields: 3,
      transcriptMessageCount: 1,
      isOwnerPreview: true,
    });
    expect(JSON.stringify(payload)).not.toContain("+911234567890");
    expect(JSON.stringify(payload)).not.toContain("secret-crm");
    expect(payload.properties).not.toHaveProperty("name");
    expect(payload.properties).not.toHaveProperty("transcript");
    expect(payload.properties).not.toHaveProperty("formFieldResponses");
  });
});
