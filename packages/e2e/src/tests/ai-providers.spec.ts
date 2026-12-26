import { expect, test } from "@playwright/test";

// `E2E_MOCK_LLM` makes the connection test pass for any key that does not
// contain "invalid". No request leaves for a real provider.
const INVALID_KEY = "e2e-invalid-key-0000";
const VALID_KEY = "e2e-fake-key-secret-wxyz";

test("owner can connect a provider, use it for Chat and remove it", async ({
  page,
}) => {
  test.setTimeout(120_000);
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

  await row.getByRole("button", { name: "Remove" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("500 responses");
  await dialog.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText(label)).toHaveCount(0, { timeout: 30_000 });
  await expect(chat.getByLabel("Provider")).toContainText("ConvoForm default");
});
