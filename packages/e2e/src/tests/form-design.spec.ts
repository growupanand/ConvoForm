import { type Page, expect, test } from "@playwright/test";
import { publishForm } from "../agent/helpers/formUi";

async function createBlankFormForDesign(page: Page) {
  await page.goto("/forms");
  await page.getByRole("heading", { name: "Forms" }).waitFor({
    state: "visible",
    timeout: 30_000,
  });
  await page
    .getByRole("button", { name: "New Form", exact: true })
    .first()
    .click();
  await page.getByRole("menuitem", { name: "Blank form" }).click();
  await page.waitForURL(/\/forms\/[^/?#]+/, { timeout: 60_000 });
  const formId = new URL(page.url()).pathname.split("/")[2];
  if (!formId) {
    throw new Error("Could not read form id after creating a blank form.");
  }
  await page.getByText("New form").waitFor({
    state: "visible",
    timeout: 60_000,
  });
  return formId;
}

async function saveDesignChanges(page: Page) {
  const saveButton = page.getByTestId("design-save-changes");
  await expect(saveButton).toBeEnabled({ timeout: 20_000 });
  await saveButton.click();
  await expect(saveButton).toHaveCount(0, { timeout: 20_000 });
  await expect(page.getByTestId("design-save-status")).toHaveCount(0, {
    timeout: 20_000,
  });
}

test.describe("Form design settings", () => {
  test("design edits preview live and persist only after Save design", async ({
    page,
    context,
  }) => {
    test.setTimeout(180_000);

    const formId = await createBlankFormForDesign(page);
    await publishForm(page);

    const previewStart = page
      .locator("#welcome-screen")
      .getByRole("button", { name: "Start" });
    await expect(previewStart).toHaveCSS(
      "background-color",
      "rgb(15, 23, 42)",
      { timeout: 30_000 },
    );

    const saveButton = page.getByTestId("design-save-changes");
    const saveStatus = page.getByTestId("design-save-status");
    // The save action and status are hidden while there is nothing to save.
    await expect(saveButton).toHaveCount(0);
    await expect(saveStatus).toHaveCount(0);

    await page.getByRole("tab", { name: "Colors" }).click();

    // Draft edits preview immediately without saving to the form yet.
    const buttonColor = page.getByTestId("design-color-buttonColor");
    await buttonColor.fill("#E11D48");
    await buttonColor.blur();
    await expect(previewStart).toHaveCSS(
      "background-color",
      "rgb(225, 29, 72)",
      { timeout: 5_000 },
    );
    await expect(page.getByText("Preview · Unsaved")).toHaveCount(0);
    await expect(saveButton).toBeVisible();
    await expect(saveButton).toBeEnabled();
    await expect(saveStatus).toContainText("Unsaved design changes");
    await expect(
      page.getByRole("button", { name: "Published", exact: true }),
    ).toBeDisabled();

    // The Save design button stays visible inside the editor viewport.
    const saveBox = await saveButton.boundingBox();
    const viewport = page.viewportSize();
    expect(saveBox).not.toBeNull();
    expect((saveBox?.y ?? 0) + (saveBox?.height ?? 0)).toBeLessThanOrEqual(
      viewport?.height ?? 0,
    );

    // Respondents keep seeing the published snapshot until save + publish.
    const publicPage = await context.newPage();
    await publicPage.goto(`/view/${formId}`, { waitUntil: "networkidle" });
    await expect(
      publicPage
        .locator("#welcome-screen")
        .getByRole("button", { name: "Start" }),
    ).toHaveCSS("background-color", "rgb(15, 23, 42)", { timeout: 30_000 });
    await publicPage.close();

    // Save design persists the draft and marks the form as changed.
    await saveButton.click();
    await expect(saveButton).toHaveCount(0, { timeout: 20_000 });
    await expect(saveStatus).toHaveCount(0, { timeout: 20_000 });
    await expect(previewStart).toHaveCSS(
      "background-color",
      "rgb(225, 29, 72)",
    );
    const publishButton = page.getByRole("button", {
      name: "Publish changes",
      exact: true,
    });
    await expect(publishButton).toBeEnabled({ timeout: 20_000 });

    await publishButton.click();
    await expect(
      page.getByRole("button", { name: "Published", exact: true }),
    ).toBeDisabled({ timeout: 30_000 });

    const publishedPage = await context.newPage();
    await publishedPage.goto(`/view/${formId}`, { waitUntil: "networkidle" });
    await expect(
      publishedPage
        .locator("#welcome-screen")
        .getByRole("button", { name: "Start" }),
    ).toHaveCSS("background-color", "rgb(225, 29, 72)", { timeout: 30_000 });
    await publishedPage.close();

    // Discard reverts the preview to the last saved design.
    await buttonColor.fill("#16A34A");
    await buttonColor.blur();
    await expect(previewStart).toHaveCSS(
      "background-color",
      "rgb(22, 163, 74)",
      { timeout: 5_000 },
    );
    await page.getByTestId("design-discard-changes").click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Discard changes" })
      .click();
    await expect(previewStart).toHaveCSS(
      "background-color",
      "rgb(225, 29, 72)",
      { timeout: 5_000 },
    );
    await expect(saveButton).toHaveCount(0);
    await expect(page.getByText("Preview · Unsaved")).toHaveCount(0);

    // Applying a preset highlights it; editing a color clears the highlight.
    await page.getByRole("tab", { name: "Theme" }).click();
    await page.getByTestId("design-preset-ocean").click();
    await expect(page.getByTestId("design-preset-ocean")).toHaveAttribute(
      "aria-pressed",
      "true",
      { timeout: 20_000 },
    );

    await page.getByRole("tab", { name: "Colors" }).click();
    const accentColor = page.getByTestId("design-color-accentColor");
    await accentColor.fill("#123456");
    await accentColor.blur();
    await page.getByRole("tab", { name: "Theme" }).click();
    await expect(page.getByTestId("design-preset-ocean")).toHaveAttribute(
      "aria-pressed",
      "false",
      { timeout: 20_000 },
    );

    // Brand mode fills a readable palette from one color with no warning.
    const brandColor = page.getByTestId("design-brand-color");
    await brandColor.fill("#16A34A");
    await brandColor.blur();
    await page.getByRole("tab", { name: "Colors" }).click();
    await expect(page.getByTestId("design-color-buttonColor")).toHaveValue(
      "#16A34A",
      { timeout: 20_000 },
    );
    await expect(page.getByText(/Low contrast:/)).toHaveCount(0);
    await saveDesignChanges(page);

    // A low-contrast pair shows a non-blocking warning and still saves.
    const backgroundColor = page.getByTestId("design-color-backgroundColor");
    const fontColor = page.getByTestId("design-color-fontColor");
    await backgroundColor.fill("#FFFFFF");
    await backgroundColor.blur();
    await fontColor.fill("#F8FAFC");
    await fontColor.blur();
    await expect(page.getByText(/Low contrast:/).first()).toBeVisible({
      timeout: 20_000,
    });
    await expect(fontColor).toHaveValue("#F8FAFC");
    await saveDesignChanges(page);

    // Reset restores the default look.
    await page.getByRole("button", { name: "Reset to default look" }).click();
    await expect(backgroundColor).toHaveValue("#F9FAFB", { timeout: 20_000 });
    await expect(buttonColor).toHaveValue("#0F172A");
    await saveDesignChanges(page);

    // Font size scales the live preview and persists with the design.
    await page.getByRole("tab", { name: "Text" }).click();
    const largeFontSize = page.getByTestId("design-font-size-large");
    await largeFontSize.click();
    await expect(largeFontSize).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#welcome-screen h2").first()).toHaveCSS(
      "font-size",
      "54px",
      { timeout: 5_000 },
    );
    await expect(saveStatus).toContainText("Unsaved design changes");
    await saveDesignChanges(page);

    // Per-screen design: customize Questions screen and change accent + radius
    // without changing the other screens.
    await page.getByText("Questions screen", { exact: true }).first().click();
    await page.getByRole("tab", { name: "Colors" }).click();
    await expect(accentColor).toBeVisible({ timeout: 20_000 });
    await accentColor.fill("#E11D48");
    await accentColor.blur();
    await expect(saveStatus).toContainText("Unsaved design changes");
    await page.getByRole("tab", { name: "Shape" }).click();
    await page.getByTestId("design-radius-pill").click();
    await expect(page.getByTestId("design-radius-pill")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await saveDesignChanges(page);

    await page.getByText("Landing screen", { exact: true }).first().click();
    await page.getByRole("tab", { name: "Colors" }).click();
    await expect(accentColor).toHaveValue("#0F172A", { timeout: 20_000 });
  });
});
