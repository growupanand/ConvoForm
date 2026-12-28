import { expect, test } from "@playwright/test";

import { createBlankForm } from "../agent/helpers/formUi";
import {
  deleteInvitationsForEmail,
  deleteTestUser,
  getTestUserSession,
  signInAsNewMember,
  signInWithTestUtils,
} from "../utils/auth";

test("owner can invite, accept, change role and remove a member", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);

  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const inviteeEmail = `e2e_member_${unique}@example.com`;
  const inviteeName = "E2E Member";

  try {
    await page.goto("/settings/members");
    await expect(
      page.getByRole("heading", { name: "Members", exact: true }),
    ).toBeVisible({ timeout: 30_000 });

    await page.getByRole("button", { name: "Invite member" }).click();
    await page.getByLabel("Email address").fill(inviteeEmail);
    await page.getByRole("button", { name: "Send invitation" }).click();
    await expect(page.getByText(inviteeEmail)).toBeVisible({
      timeout: 30_000,
    });

    const inviteeContext = await browser.newContext();
    const inviteePage = await inviteeContext.newPage();

    try {
      await signInWithTestUtils(inviteeContext, {
        email: inviteeEmail,
        name: inviteeName,
      });

      await inviteePage.goto("/dashboard");

      await expect(
        inviteePage.getByRole("heading", { name: "Dashboard" }),
      ).toBeVisible({ timeout: 30_000 });

      await inviteePage
        .getByRole("button", { name: /organization menu/i })
        .click();
      const invitationsItem = inviteePage.getByRole("menuitem", {
        name: /invitations/i,
      });
      await expect(invitationsItem).toContainText("1", { timeout: 30_000 });
      await invitationsItem.click();

      const invitationsDialog = inviteePage.getByRole("dialog");
      await expect(
        invitationsDialog.getByRole("heading", { name: "Invitations" }),
      ).toBeVisible({ timeout: 30_000 });
      await invitationsDialog.getByRole("button", { name: "Accept" }).click();

      await expect(invitationsDialog).toHaveCount(0, { timeout: 30_000 });
    } finally {
      await inviteeContext.close();
    }

    await page.reload();
    const memberRow = page.getByRole("row", {
      name: new RegExp(inviteeEmail),
    });
    await expect(memberRow).toBeVisible({ timeout: 30_000 });

    await memberRow.getByRole("combobox").click();
    await page.getByRole("option", { name: "Admin" }).click();
    await expect(memberRow.getByRole("combobox")).toContainText("Admin", {
      timeout: 30_000,
    });

    await memberRow.getByRole("button", { name: /Remove/ }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Remove member" })
      .click();
    await expect(memberRow).toHaveCount(0, { timeout: 30_000 });
  } finally {
    await deleteInvitationsForEmail(inviteeEmail);
    await deleteTestUser(inviteeEmail);
  }
});

test("a member can view forms and settings but not change them", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);

  const email = `e2e_viewer_${Date.now()}@example.com`;
  const { organizationId } = await getTestUserSession();
  const formId = await createBlankForm(page);
  // Without this, the context would start with the owner's cookies.
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  });

  try {
    await signInAsNewMember(context, { email, organizationId });
    const memberPage = await context.newPage();
    const notice = memberPage.getByText("View only.");

    await memberPage.goto("/forms");
    await expect(memberPage.locator(`a[href="/forms/${formId}"]`)).toBeVisible({
      timeout: 30_000,
    });
    await expect(
      memberPage.getByRole("button", { name: "New Form", exact: true }),
    ).toHaveCount(0);

    await memberPage.goto(`/forms/${formId}`);
    await expect(notice).toBeVisible({ timeout: 30_000 });
    await expect(
      memberPage.getByRole("heading", { name: "Questions" }),
    ).toBeVisible();
    await expect(
      memberPage.getByRole("button", { name: /Publish|Test with AI/ }),
    ).toHaveCount(0);

    await memberPage.goto(`/forms/${formId}/settings`);
    await expect(notice).toBeVisible({ timeout: 30_000 });
    await expect(memberPage.locator("#isFormPublished")).toBeDisabled();

    // The API refuses too, whatever the page shows.
    const response = await memberPage.request.post("/api/trpc/form.delete", {
      data: { json: { id: formId } },
    });
    expect(response.status()).toBe(403);
  } finally {
    await context.close();
    await deleteTestUser(email);
    await page.request.post("/api/trpc/form.delete", {
      data: { json: { id: formId } },
    });
  }
});
