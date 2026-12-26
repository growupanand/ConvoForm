import { describe, expect, it } from "bun:test";
import { buildResponseCompletedPayload } from "../src/actions/webhook/buildWebhookPayload";
import { formatFieldValueForExport } from "../src/lib/videoAnswer";

describe("number exports", () => {
  it("leaves canonical numeric answers unchanged in exports", () => {
    expect(formatFieldValueForExport("1250", "number")).toBe("1250");
    expect(formatFieldValueForExport("-12.5", "number")).toBe("-12.5");
  });

  it("sends the canonical value without affixes in webhooks", () => {
    const payload = buildResponseCompletedPayload({
      conversation: {
        id: "conversation_1",
        formId: "form_1",
        formFieldResponses: [
          {
            id: "field_1",
            fieldName: "Budget",
            fieldValue: "1250",
            fieldConfiguration: {
              inputType: "number",
              inputConfiguration: {
                prefix: "₹",
                suffix: " / mo",
                allowDecimals: false,
                showSlider: false,
              },
            },
          },
        ],
        metaData: {},
        finishedAt: new Date("2026-01-01T10:00:00.000Z"),
        createdAt: new Date("2026-01-01T09:55:00.000Z"),
        channelType: null,
      } as never,
      formName: "Number form",
    });

    expect(payload.data.fields[0]?.fieldValue).toBe("1250");
    expect(payload.data.fields[0]?.inputType).toBe("number");
  });
});
