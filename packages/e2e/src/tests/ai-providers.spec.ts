import { db, eq } from "@convoform/db";
import { form as formTable } from "@convoform/db/src/schema";
import { expect, test } from "@playwright/test";

import { createBlankForm, publishForm } from "../agent/helpers/formUi";
import {
  deleteTestUser,
  getTestUserSession,
  signInAsNewMember,
} from "../utils/auth";

// `E2E_MOCK_LLM` makes the connection test pass for any key that does not
// contain "invalid", and answers the chat. No request leaves for a real
// provider.
const INVALID_KEY = "e2e-invalid-key-0000";
const VALID_KEY = "e2e-fake-key-secret-wxyz";

test("owner can connect a provider, use it for Chat and remove it", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  const label = `E2E key ${Date.now()}`;

  await page.goto("/settings/ai-providers");
  await expect(
    page.getByRole("heading", { name: "AI providers", exact: true }),
  ).toBeVisible({ timeout: 30_000 });

  await page.getByRole("button", { name: "Add provider" }).click();
  const form = page.getByRole("form", { name: "Add provider" });
  const save = form.getByRole("button", { name: "Save" });
  const runTest = form.getByRole("button", { name: "Test connection" });

  await form.getByLabel("Name").fill(label);
  await form.getByLabel("API key").fill(INVALID_KEY);
  await expect(save).toBeDisabled();
  await runTest.click();
  await expect(
    form.getByText("The provider rejected this API key."),
  ).toBeVisible({ timeout: 30_000 });
  await expect(save).toBeDisabled();

  await form.getByLabel("API key").fill(VALID_KEY);
  await runTest.click();
  await expect(form.getByText("The connection works")).toBeVisible({
    timeout: 30_000,
  });
  await save.click();

  const row = page.getByRole("listitem").filter({ hasText: label }).first();
  await expect(row.getByText("Working")).toBeVisible({ timeout: 30_000 });
  await expect(row.getByText("••••wxyz")).toBeVisible();
  expect(await page.content()).not.toContain(VALID_KEY);

  // Replacing starts with an empty field.
  await row.getByRole("button", { name: "Replace key" }).click();
  await expect(row.getByLabel("New API key")).toHaveValue("");
  await row.getByRole("button", { name: "Cancel" }).click();

  const chat = page.getByRole("form", { name: "Chat model" });
  await chat.getByLabel("Provider").click();
  await page.getByRole("option", { name: new RegExp(label) }).click();
  await chat.getByRole("button", { name: "Test", exact: true }).click();
  await expect(chat.getByText("This model works.")).toBeVisible({
    timeout: 30_000,
  });
  await chat.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Chat model saved")).toBeVisible({
    timeout: 30_000,
  });

  await page.reload();
  await expect(chat.getByLabel("Provider")).toContainText(label, {
    timeout: 30_000,
  });

  await test.step("Chat and Background on the key lift the response limits", async () => {
    const unlimited = page.getByText("Unlimited (using your own AI key)");
    await expect(page.getByText("Background still runs on")).toBeVisible();
    await expect(unlimited).toHaveCount(0);

    const background = page.getByRole("form", { name: "Background model" });
    await background.getByLabel("Provider").click();
    await page.getByRole("option", { name: new RegExp(label) }).click();
    await background.getByRole("button", { name: "Test", exact: true }).click();
    await expect(background.getByText("This model works.")).toBeVisible({
      timeout: 30_000,
    });
    await background.getByRole("button", { name: "Save" }).click();

    await expect(unlimited).toBeVisible({ timeout: 30_000 });
    await expect(
      page.getByText("your organization has no response limits"),
    ).toBeVisible();
  });

  await test.step("a member sees the list without any controls", async () => {
    const email = `e2e_member_${Date.now()}@example.com`;
    const { organizationId } = await getTestUserSession();
    // Without this, the context would start with the owner's cookies.
    const context = await browser.newContext({
      storageState: { cookies: [], origins: [] },
    });

    try {
      await signInAsNewMember(context, { email, organizationId });
      const memberPage = await context.newPage();
      await memberPage.goto("/settings/ai-providers");

      await expect(
        memberPage.getByText("Only owners and admins can change these"),
      ).toBeVisible({ timeout: 30_000 });
      const main = memberPage.getByRole("main").first();
      await expect(
        main.getByRole("listitem").filter({ hasText: label }).first(),
      ).toContainText("••••wxyz");
      await expect(
        main.getByRole("button", { name: /Add|Test|Replace|Remove|Save/ }),
      ).toHaveCount(0);
      await expect(main.getByRole("combobox")).toHaveCount(0);
    } finally {
      await context.close();
      await deleteTestUser(email);
    }
  });

  await test.step("a response arrives while Chat uses the key", async () => {
    const formId = await createBlankForm(page);

    try {
      await publishForm(page);
      await page.goto(`/view/${formId}`);
      await page.getByRole("button", { name: "Start" }).click();
      const answer = page.getByPlaceholder("Type here...");
      await answer.fill("Ada Lovelace");
      await answer.press("Enter");
      await expect(
        page.getByRole("heading", { name: "Thank you for filling the form." }),
      ).toBeVisible({ timeout: 30_000 });

      await page.goto(`/forms/${formId}/conversations`);
      await page
        .locator(
          `a[href^="/forms/${formId}/conversations/"]:not([href$="/table"])`,
        )
        .first()
        .click();
      await expect(page.getByText("Chat History")).toBeVisible({
        timeout: 30_000,
      });
      await expect(page.getByText("Ada Lovelace").first()).toBeVisible();
      // The key works, so nothing says that the default model stepped in.
      await expect(
        page.getByText("Answered with ConvoForm's default model"),
      ).toHaveCount(0);
    } finally {
      await db.delete(formTable).where(eq(formTable.id, formId));
    }
  });

  await page.goto("/settings/ai-providers");
  await row.getByRole("button", { name: "Remove" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("500 responses");
  await dialog.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText(label)).toHaveCount(0, { timeout: 30_000 });
  await expect(chat.getByLabel("Provider")).toContainText("ConvoForm default");
  await expect(page.getByText("The free limits apply")).toBeVisible();
  await expect(page.getByText("Unlimited (using your own AI key)")).toHaveCount(
    0,
  );
});
