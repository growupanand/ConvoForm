import { expect, test } from "@playwright/test";

test.describe("Performance & Optimistic UI", () => {
  test("Optimistic UI: Title update should happen immediately", async ({
    page,
  }) => {
    // 1. Create a form
    await page.goto("/forms");

    // Wait for the protected shell to finish loading before interacting.
    // The dev server can be slow to serve its first chunk after a restart.
    await expect(page.getByRole("heading", { name: "Forms" })).toBeVisible({
      timeout: 30000,
    });

    await page
      .getByRole("button", { name: "New Form", exact: true })
      .first()
      .click();
    await page.getByRole("menuitem", { name: "Blank form" }).click();
    await page.waitForURL("**/forms/**");

    // 2. Intercept the update request and delay it
    await page.route("**/api/trpc/form.patch*", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      await route.continue();
    });

    // 3. Change title. The form header loads its data client-side, so wait
    // for the title input before interacting with it.
    const newTitle = "Optimistic Title Check";
    // The title is the first text box on the page. Don't select it by its
    // value: that stops matching as soon as the title changes.
    const input = page.getByRole("textbox").first();
    await expect(input).toHaveValue("New form", { timeout: 30000 });

    const saved = page.waitForResponse((response) =>
      response.url().includes("form.patch"),
    );
    await input.fill(newTitle);

    // 4. Verify title changed immediately in UI (before 2s delay)
    await expect(input).toHaveValue(newTitle);

    // The title stays after the delayed save completes
    expect((await saved).ok()).toBeTruthy();
    await expect(input).toHaveValue(newTitle);
  });
});
