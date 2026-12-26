import { describe, expect, it } from "bun:test";
import { render } from "@react-email/render";

import { ContinueOnDesktopEmail } from "../src/templates/continue-on-desktop-email";
import { FormResponseEmail } from "../src/templates/form-response-email";
import { MagicLinkEmail } from "../src/templates/magic-link-email";
import { OrganizationInvitationEmail } from "../src/templates/organization-invitation-email";

const url = "https://convoform.com/some/link";

function renderFormResponse(messageCount: number) {
  return render(
    FormResponseEmail({
      formName: "Project inquiry",
      responseId: "response_1",
      responseLink: url,
      currentFieldResponses: [
        { fieldName: "Full name", fieldValue: "Asha Rao", inputType: "text" },
        { fieldName: "Budget", fieldValue: null, inputType: "text" },
      ],
      transcript: Array.from({ length: messageCount }, (_, index) => ({
        role: index % 2 === 0 ? ("assistant" as const) : ("user" as const),
        content: `Message ${index + 1}.`,
      })),
      metadata: {
        userAgent: { browser: { name: "Chrome" }, os: { name: "macOS" } },
        geoDetails: { city: "Pune", country: "India" },
        submittedAt: "2026-12-20T10:00:00.000Z",
        ipAddress: "203.0.113.7",
      },
    }),
  );
}

describe("email templates", () => {
  it("renders a new response with its chat transcript", async () => {
    const html = await renderFormResponse(4);

    expect(html).toContain("Asha Rao");
    expect(html).toContain("Message 1.");
    expect(html).toContain("Message 4.");
    expect(html).toContain(url);
    // Email apps drop most stylesheets, so the gap must be on each message.
    expect(html).toMatch(/style="[^"]*margin-bottom:\s*1rem[^"]*"/);
    expect(html).not.toContain("space-y");
    expect(html.match(/<head>/g)).toHaveLength(1);
  });

  it("shows only the last ten messages of a long chat", async () => {
    const html = await renderFormResponse(14);

    expect(html).not.toContain("Message 4.");
    expect(html).toContain("Message 5.");
    expect(html).toContain("Message 14.");
  });

  it("renders the other templates", async () => {
    expect(await render(ContinueOnDesktopEmail())).toContain("Open ConvoForm");
    expect(await render(MagicLinkEmail({ url }))).toContain(url);
    expect(
      await render(
        OrganizationInvitationEmail({
          organizationName: "Acme",
          inviterName: "Asha",
          role: "admin",
          url,
        }),
      ),
    ).toContain("Acme");
  });
});
