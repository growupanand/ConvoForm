import { db, eq } from "@convoform/db";
import { form } from "@convoform/db/src/schema";
import { expect, test } from "@playwright/test";
import {
  addTextField,
  createBlankForm,
  publishDraftChanges,
  publishForm,
  removeDefaultBlankField,
} from "../agent/helpers/formUi";

async function openFirstFieldEditor(page: import("@playwright/test").Page) {
  const firstFieldRow = page
    .locator('textarea[placeholder="Field description"]')
    .first()
    .locator("xpath=ancestor::div[contains(@class,'relative')][1]");
  await firstFieldRow.getByRole("button").first().click();
  await expect(page.getByText("Edit form field")).toBeVisible();
}

test.describe("Number field", () => {
  test("adds a number field, validates it on mobile, and shows stats", async ({
    page,
    browser,
  }) => {
    test.setTimeout(180_000);
    const formId = await createBlankForm(page);
    let respondentContext:
      | Awaited<ReturnType<typeof browser.newContext>>
      | undefined;

    try {
      await removeDefaultBlankField(page);
      await addTextField(page, {
        name: "Age",
        description: "How old are you?",
      });

      await openFirstFieldEditor(page);
      await page.getByRole("combobox", { name: "Input type" }).click();
      await page.getByRole("option", { name: "Number", exact: true }).click();

      const sliderSwitch = page.getByRole("switch", { name: "Show slider" });
      await expect(sliderSwitch).toBeDisabled();

      const minInput = page.getByPlaceholder("e.g. 0");
      const maxInput = page.getByPlaceholder("e.g. 100");
      await minInput.fill("200");
      await maxInput.fill("120");
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await expect(
        page.getByText("Max must be greater than min"),
      ).toBeVisible();

      await minInput.fill("0");
      await maxInput.fill("120");
      await expect(sliderSwitch).toBeEnabled();
      await sliderSwitch.click();

      await page.getByPlaceholder("e.g. Enter your age").fill("Enter your age");
      await page.getByPlaceholder("e.g. ₹").fill("₹");
      await page.getByPlaceholder("e.g. %").fill("yrs");

      await page.getByRole("button", { name: "Save", exact: true }).click();
      await expect(page.getByText("Edit form field")).toHaveCount(0, {
        timeout: 30_000,
      });

      await publishForm(page);
      await publishDraftChanges(page);

      // Answer publicly on a mobile viewport without owner session cookies.
      respondentContext = await browser.newContext({
        viewport: { width: 390, height: 844 },
      });
      const respondentPage = await respondentContext.newPage();
      await respondentPage.goto(`/view/${formId}`);
      await respondentPage.getByRole("button", { name: "Start" }).click();

      const numberInput = respondentPage.getByPlaceholder("Enter your age");
      await expect(numberInput).toBeVisible({ timeout: 30_000 });
      await expect(numberInput).toHaveAttribute("type", "text");
      await expect(numberInput).toHaveAttribute("inputmode", "numeric");
      await expect(numberInput).toHaveAttribute("enterkeyhint", "send");

      await numberInput.press("Enter");
      await expect(
        respondentPage.getByText("Please enter a number."),
      ).toBeVisible();

      await numberInput.fill("25");
      await expect(respondentPage.getByRole("slider")).toBeVisible();
      await respondentPage.getByRole("button", { name: "Answer" }).click();

      await expect(
        respondentPage.getByRole("heading", {
          name: "Thank you for filling the form.",
        }),
      ).toBeVisible({ timeout: 30_000 });
      await respondentContext.close();
      respondentContext = undefined;

      await page.goto(`/forms/${formId}/conversations`);
      await expect(page.getByText("Number Question Analysis")).toBeVisible({
        timeout: 30_000,
      });
      await expect(page.getByText("Age", { exact: true })).toBeVisible();
      await expect(page.getByText("1 total", { exact: true })).toBeVisible();
      await expect(page.getByText("₹25 yrs")).toHaveCount(3);

      await page.goto(`/forms/${formId}/conversations/table`);
      await expect(page.getByText("₹25 yrs").first()).toBeVisible({
        timeout: 30_000,
      });
    } finally {
      await respondentContext?.close();
      await db.delete(form).where(eq(form.id, formId));
    }
  });
});
