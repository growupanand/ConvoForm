import { type Page, expect, test } from "@playwright/test";

// Runs in the `landing-smoke` project: signed out, no auth setup. The product
// scenes play once when they scroll into view and settle on their final frame.
// Only the hero runs longer than five seconds, so only it has a control.

const heroScene = (page: Page) => page.locator(".scene").first();
const items = (page: Page) => page.locator(".scene .scene-item");

const button = (page: Page, name: "Pause" | "Play" | "Replay") =>
  heroScene(page).getByRole("button", { name: `${name} animation` });

async function expectEverySceneFinished(page: Page) {
  expect(await items(page).count()).toBeGreaterThan(0);
  await expect
    .poll(() =>
      items(page).evaluateAll(
        (nodes) =>
          nodes.filter((node) => getComputedStyle(node).opacity !== "1").length,
      ),
    )
    .toBe(0);
}

for (const width of [360, 1280]) {
  test.describe(`Landing scenes at ${width}px`, () => {
    test.use({ viewport: { width, height: 1000 } });

    test("the hero plays once, pauses, resumes and replays", async ({
      page,
    }) => {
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
      const play = button(page, "Play");
      await expect(play).toBeFocused();

      const shown = () =>
        heroScene(page).locator('.scene-item[data-on="true"]').count();
      const whenPaused = await shown();
      await page.waitForTimeout(2_000);
      expect(await shown()).toBe(whenPaused);

      await page.keyboard.press("Enter");
      await expect(pause).toBeFocused();

      const replay = button(page, "Replay");
      await expect(replay).toBeVisible({ timeout: 20_000 });
      await expect(
        heroScene(page).locator('.scene-item[data-on="false"]'),
      ).toHaveCount(0);

      // It never loops by itself.
      await page.waitForTimeout(2_000);
      await expect(replay).toBeVisible();

      await replay.click();
      await expect(pause).toBeVisible();
    });
  });
}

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
