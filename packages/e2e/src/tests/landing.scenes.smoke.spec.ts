import { type Page, expect, test } from "@playwright/test";

// Runs in the `landing-smoke` project: signed out, no auth setup. The hero loops
// while it is on screen and other scenes rotate through examples. Each has a
// pause button, and all of them rest on a finished frame without motion.

const heroScene = (page: Page) => page.locator(".scene").first();

const button = (page: Page, name: "Pause" | "Play") =>
  heroScene(page).getByRole("button", { name: `${name} animation` });

async function expectEverySceneFinished(page: Page) {
  const items = page.locator(".scene-item");
  expect(await items.count()).toBeGreaterThan(0);
  await expect
    .poll(() =>
      items.evaluateAll(
        (nodes) =>
          nodes.filter((node) => getComputedStyle(node).opacity !== "1").length,
      ),
    )
    .toBe(0);
  await expect(heroScene(page).getByText("4 of 4 saved")).toBeVisible();
  await expect(
    page.locator("#how-it-works").getByText("Finished"),
  ).toBeVisible();
}

for (const width of [360, 1280]) {
  test.describe(`Landing scenes at ${width}px`, () => {
    test.use({ viewport: { width, height: 1000 } });

    test("the hero pauses and resumes from the keyboard", async ({ page }) => {
      await page.goto("/");

      const pause = button(page, "Pause");
      await pause.scrollIntoViewIfNeeded();
      await expect(pause).toBeVisible({ timeout: 30_000 });
      const box = await pause.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);

      // Keyboard activation keeps focus on the same control.
      await pause.focus();
      await page.keyboard.press("Enter");
      await expect(button(page, "Play")).toBeFocused();

      const step = () => heroScene(page).getAttribute("data-step");
      const whenPaused = await step();
      await page.waitForTimeout(3_500);
      expect(await step()).toBe(whenPaused);

      await page.keyboard.press("Enter");
      await expect(pause).toBeFocused();
      await expect.poll(step, { timeout: 10_000 }).not.toBe(whenPaused);
    });

    test("picking an example stops the rotation", async ({ page }) => {
      await page.goto("/");

      const section = page.locator(
        'section[aria-labelledby="destinations-heading"]',
      );
      const webhooks = section.getByRole("button", { name: /^Webhooks/ });
      await webhooks.scrollIntoViewIfNeeded();
      await webhooks.click();
      await expect(section.getByText("200 OK in 184 ms")).toBeVisible();

      // Longer than one turn of the rotation.
      await page.mouse.move(0, 0);
      await page.waitForTimeout(6_000);
      await expect(webhooks).toHaveAttribute("aria-pressed", "true");
    });

    test("the sample editor updates its preview", async ({ page }) => {
      await page.goto("/");

      const editor = page.locator('section[aria-labelledby="editor-heading"]');
      const title = editor.getByLabel("Title").first();
      await title.scrollIntoViewIfNeeded();
      await title.fill("Book a site visit");
      await expect(
        editor.getByText("Book a site visit", { exact: true }).last(),
      ).toBeVisible();
    });

    test("how it works options change with a click and arrow keys", async ({
      page,
    }) => {
      await page.goto("/");

      const targets = page.getByRole("radiogroup", {
        name: "Where the answers go",
      });
      await targets.scrollIntoViewIfNeeded();
      await targets.getByRole("radio", { name: "Webhook" }).click();
      await expect(
        page.locator("#how-it-works").getByText("POST api.example.com/leads"),
      ).toBeVisible();
      await page.keyboard.press("ArrowRight");
      await expect(
        targets.getByRole("radio", { name: "Google Sheet" }),
      ).toHaveAttribute("aria-checked", "true");
    });
  });
}

test.describe("Response page", () => {
  test("shows the app page and keeps its bar while it scrolls", async ({
    page,
  }) => {
    await page.goto("/");
    const section = page.locator(
      'section[aria-labelledby="responses-heading"]',
    );
    await section.scrollIntoViewIfNeeded();

    const response = section.getByRole("region", { name: /^Sample response/ });
    await expect(response.getByText("Chat History")).toBeVisible();

    await section.getByRole("button", { name: "Tracking data" }).click();
    await expect(response.getByText("utm_campaign")).toBeInViewport();
    await expect(
      response.getByRole("heading", { name: "Priya Nair" }),
    ).toBeInViewport();
  });
});

test.describe("Landing scene fallbacks", () => {
  test("?static=1 shows every final frame and no control", async ({ page }) => {
    await page.goto("/?static=1");

    await expect(page.locator("html")).toHaveAttribute("data-static", "1");
    await expectEverySceneFinished(page);
    await expect(page.getByRole("button", { name: /animation$/ })).toHaveCount(
      0,
    );
  });

  test("reduced motion shows every final frame and no control", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    await expectEverySceneFinished(page);
    await expect(page.getByRole("button", { name: /animation$/ })).toHaveCount(
      0,
    );
  });
});

test.describe("Landing scenes without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("show every final frame and no control", async ({ page }) => {
    await page.goto("/");

    await expectEverySceneFinished(page);
    await expect(page.getByRole("button", { name: /animation$/ })).toHaveCount(
      0,
    );
  });
});
