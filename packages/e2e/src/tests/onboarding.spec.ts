import { expect, test } from "@playwright/test";

import {
  createImportedTestUser,
  createOnboardingTestUser,
  deleteOnboardingTestUser,
  signInWithMagicLink,
} from "../utils/auth";

test.use({ storageState: { cookies: [], origins: [] } });

test("new user lands on forms without the organization screen", async ({
  page,
}) => {
  test.setTimeout(180_000);

  const { email, name } = await createOnboardingTestUser();

  try {
    await page.goto("/auth/register");
    await expect(
      page.getByRole("heading", { name: "Create your ConvoForm account" }),
    ).toBeVisible({ timeout: 30_000 });

    await signInWithMagicLink(page, {
      email,
      name,
      callbackURL: "/forms",
      newUserCallbackURL: "/forms",
    });

    await page.waitForURL("**/forms", { timeout: 90_000 });

    await expect(page).not.toHaveURL(/\/organizations/);
    await expect(
      page.getByRole("heading", { name: "Forms", exact: true }),
    ).toBeVisible({
      timeout: 30_000,
    });
    await expect(
      page.getByRole("button", { name: "New Form", exact: true }).first(),
    ).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("No Forms Yet")).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText("Ava's workspace")).toBeVisible({
      timeout: 30_000,
    });

    // Create a second organization from the sidebar switcher.
    await page
      .getByRole("button", { name: /Ava's workspace/i })
      .first()
      .click();
    await page.getByRole("menuitem", { name: /create organization/i }).click();
    await page.getByLabel("Name", { exact: true }).fill("E2E Second Org");
    await page.getByRole("button", { name: "Create", exact: true }).click();

    await page.waitForURL("**/forms", { timeout: 30_000 });
    await expect(page.getByText("E2E Second Org")).toBeVisible({
      timeout: 30_000,
    });

    // Switch back to the personal workspace.
    await page
      .getByRole("button", { name: /E2E Second Org/i })
      .first()
      .click();
    await page.getByRole("menuitem", { name: /Ava's workspace/i }).click();
    await page.waitForURL("**/dashboard", { timeout: 30_000 });
    await expect(page.getByText("Ava's workspace")).toBeVisible({
      timeout: 30_000,
    });

    // Sign out and confirm a protected route redirects to sign-in.
    await page.getByRole("button", { name: "Open account menu" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await page.waitForURL((url) => url.pathname === "/", { timeout: 30_000 });

    await page.goto("/dashboard");
    await page.waitForURL(/\/auth\/sign-in/, { timeout: 30_000 });
  } finally {
    await deleteOnboardingTestUser(email);
  }
});

test("an imported user signs in with the same auth id", async ({ page }) => {
  test.setTimeout(120_000);

  const { id, email, name } = await createImportedTestUser();

  try {
    await signInWithMagicLink(page, {
      email,
      name,
      callbackURL: "/dashboard",
    });

    const sessionUserId = await page.evaluate(async () => {
      const response = await fetch("/api/auth/get-session", {
        cache: "no-store",
      });
      const session = (await response.json()) as {
        user?: { id?: string } | null;
      } | null;
      return session?.user?.id;
    });

    expect(sessionUserId).toBe(id);
  } finally {
    await deleteOnboardingTestUser(email);
  }
});
