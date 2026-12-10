import { describe, expect, it } from "bun:test";
import { render } from "@react-email/render";
import { FormResponseEmail } from "../src/templates/form-response-email";

const baseProps = {
  formName: "Referral form",
  responseId: "response_1",
  responseLink: "https://convoform.com/forms/form_1/conversations/response_1",
};

describe("FormResponseEmail repeatable groups", () => {
  it("renders group entries readably instead of the raw JSON string", async () => {
    const entries = [
      { Name: "Rahul", Phone: "+91 98765 43210", Email: "rahul@example.com" },
      { Name: "Priya", Phone: "9876543210", Email: "priya@example.com" },
    ];

    const html = await render(
      FormResponseEmail({
        ...baseProps,
        currentFieldResponses: [
          {
            fieldName: "Referral contacts",
            fieldValue: JSON.stringify(entries),
            inputType: "repeatableGroup",
          },
        ],
      }),
    );

    const text = html.replace(/<!--.*?-->/g, "");

    expect(text).toContain("2 entries");
    expect(text).toContain("Rahul");
    expect(text).toContain("priya@example.com");
    expect(text).not.toContain("&quot;Name&quot;");
  });

  it("keeps a text answer that looks like JSON as plain text", async () => {
    const html = await render(
      FormResponseEmail({
        ...baseProps,
        currentFieldResponses: [
          {
            fieldName: "Notes",
            fieldValue: '{"a":1}',
            inputType: "text",
          },
        ],
      }),
    );

    expect(html).toContain("{&quot;a&quot;:1}");
    expect(html).not.toContain("entries");
  });
});
