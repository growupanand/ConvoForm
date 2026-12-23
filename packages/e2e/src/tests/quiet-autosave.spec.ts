import { db, eq } from "@convoform/db";
import { form, formField } from "@convoform/db/src/schema";
import { type Locator, type Page, expect, test } from "@playwright/test";
import { getTestUserSession } from "../utils/auth";

async function seedQuietAutosaveForm({
  title = "Quiet autosave form",
  fields = [
    { name: "First field", description: "Question A?" },
    { name: "Second field", description: "Question B?" },
  ],
}: {
  title?: string;
  fields?: { name: string; description: string }[];
} = {}) {
  const session = await getTestUserSession();
  const [savedForm] = await db
    .insert(form)
    .values({
      name: "E2E quiet autosave",
      overview: "Seed form for quiet autosave browser tests.",
      welcomeScreenTitle: title,
      welcomeScreenMessage: "Fill this short form.",
      welcomeScreenCTALabel: "Start",
      userId: session.id,
      organizationId: session.organizationId,
    })
    .returning({ id: form.id });

  if (!savedForm) {
    throw new Error("Could not seed quiet autosave form");
  }

  const savedFields = await db
    .insert(formField)
    .values(
      fields.map((field) => ({
        formId: savedForm.id,
        fieldName: field.name,
        fieldDescription: field.description,
        fieldConfiguration: {
          inputType: "text" as const,
          inputConfiguration: {},
        },
      })),
    )
    .returning({ id: formField.id });

  await db
    .update(form)
    .set({ formFieldsOrders: savedFields.map((field) => field.id) })
    .where(eq(form.id, savedForm.id));

  return {
    formId: savedForm.id,
    fieldIds: savedFields.map((field) => field.id),
  };
}

async function openQuestionsScreen(page: Page) {
  const description = page.getByPlaceholder("Field description").first();
  if (!(await description.isVisible().catch(() => false))) {
    await page.getByRole("button", { name: "Questions screen" }).click();
  }
  await description.waitFor({ state: "visible", timeout: 15_000 });
}

async function dragDescriptionAbove(
  page: Page,
  descriptions: Locator,
  fromIndex: number,
  toIndex: number,
) {
  const source = descriptions.nth(fromIndex);
  const target = descriptions.nth(toIndex);
  const grip = source
    .locator('xpath=ancestor::div[contains(@class,"relative")][1]')
    .getByRole("button")
    .last();
  await grip.scrollIntoViewIfNeeded();
  await page.waitForTimeout(100);
  const targetBox = await target.boundingBox();
  const gripBox = await grip.boundingBox();
  if (!targetBox || !gripBox) {
    throw new Error("Missing bounding boxes for field drag");
  }

  await page.mouse.move(
    gripBox.x + gripBox.width / 2,
    gripBox.y + gripBox.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(targetBox.x + 80, targetBox.y + targetBox.height / 2, {
    steps: 12,
  });
  await page.mouse.move(targetBox.x + 80, targetBox.y - 8, { steps: 12 });
  await page.waitForTimeout(120);
  await page.mouse.up();
  await page.waitForTimeout(150);
}

test.describe("Quiet autosave", () => {
  test("keeps focus during a slow save, saves the latest text, and enables Publish changes", async ({
    page,
  }) => {
    const { formId } = await seedQuietAutosaveForm({
      title: "Quiet autosave form",
      fields: [{ name: "First field", description: "Question A?" }],
    });

    await page.route("**/api/trpc/form.updateForm**", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 700));
      await route.continue();
    });

    await page.goto(`/forms/${formId}`);
    const title = page.getByPlaceholder("Page Heading");
    await title.waitFor({ state: "visible", timeout: 15_000 });

    await title.click();
    await title.press("End");
    await title.type(" — draft");
    await page.waitForTimeout(850);

    await expect(title).toBeFocused();
    await expect(title).toBeEnabled();

    await title.type(" more");
    const publishButton = page.getByRole("button", {
      name: "Publish changes",
      exact: true,
    });
    await expect(publishButton).toBeEnabled({ timeout: 8_000 });
    await expect(title).toBeFocused();
    await expect(title).toBeEnabled();
    await expect(title).toHaveValue("Quiet autosave form — draft more");

    await expect
      .poll(async () => {
        const [row] = await db
          .select({ title: form.welcomeScreenTitle })
          .from(form)
          .where(eq(form.id, formId));
        return row?.title;
      })
      .toBe("Quiet autosave form — draft more");
  });

  test("keeps a dragged field order through an unrelated save refetch", async ({
    page,
  }) => {
    const { formId, fieldIds } = await seedQuietAutosaveForm();

    await page.route("**/api/trpc/form.updateForm**", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 800));
      await route.continue();
    });

    await page.goto(`/forms/${formId}`);
    await openQuestionsScreen(page);

    const descriptions = page.getByPlaceholder("Field description");
    await expect(descriptions.nth(0)).toHaveValue("Question A?");
    await expect(descriptions.nth(1)).toHaveValue("Question B?");

    await dragDescriptionAbove(page, descriptions, 1, 0);
    await expect(descriptions.nth(0)).toHaveValue("Question B?");

    // Edit the other field while the reorder request is still in flight. The
    // field patch invalidates the form query, which must not restore old order.
    const otherDescription = descriptions.nth(1);
    await otherDescription.click();
    await otherDescription.press("End");
    await otherDescription.type(" edited");

    await expect
      .poll(
        async () => {
          const [row] = await db
            .select({ orders: form.formFieldsOrders })
            .from(form)
            .where(eq(form.id, formId));
          return row?.orders;
        },
        { timeout: 8_000 },
      )
      .toEqual([fieldIds[1], fieldIds[0]]);

    await expect(descriptions.nth(0)).toHaveValue("Question B?");
    await expect(descriptions.nth(1)).toHaveValue("Question A? edited");

    await page.reload();
    await openQuestionsScreen(page);
    const reloadedDescriptions = page.getByPlaceholder("Field description");
    await expect(reloadedDescriptions.nth(0)).toHaveValue("Question B?");
    await expect(reloadedDescriptions.nth(1)).toHaveValue("Question A? edited");
  });

  test("persists a reorder revert made while the previous reorder is still saving", async ({
    page,
  }) => {
    const { formId, fieldIds } = await seedQuietAutosaveForm();

    await page.route("**/api/trpc/form.updateForm**", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1_200));
      await route.continue();
    });

    await page.goto(`/forms/${formId}`);
    await openQuestionsScreen(page);

    const descriptions = page.getByPlaceholder("Field description");
    await expect(descriptions.nth(0)).toHaveValue("Question A?");
    await expect(descriptions.nth(1)).toHaveValue("Question B?");

    let updateRequests = 0;
    page.on("request", (request) => {
      if (request.url().includes("form.updateForm")) {
        updateRequests += 1;
      }
    });

    // Drag B above A, then immediately drag A back above B while the first
    // reorder save is still in flight.
    const firstReorderRequest = page.waitForRequest((request) =>
      request.url().includes("form.updateForm"),
    );
    await dragDescriptionAbove(page, descriptions, 1, 0);
    await expect(descriptions.nth(0)).toHaveValue("Question B?");
    await firstReorderRequest;
    await dragDescriptionAbove(page, descriptions, 1, 0);
    await expect(descriptions.nth(0)).toHaveValue("Question A?");

    const publishButton = page.getByRole("button", {
      name: "Publish changes",
      exact: true,
    });
    await expect(publishButton).toBeEnabled({ timeout: 20_000 });
    await expect(
      page.getByRole("button", { name: "Saving changes…", exact: true }),
    ).toHaveCount(0);
    expect(updateRequests).toBeGreaterThanOrEqual(2);

    const [savedForm] = await db
      .select({ orders: form.formFieldsOrders })
      .from(form)
      .where(eq(form.id, formId));
    expect(savedForm?.orders).toEqual([fieldIds[0], fieldIds[1]]);
  });

  test("keeps text and focus on a failed save, then retries inline", async ({
    page,
  }) => {
    const { formId } = await seedQuietAutosaveForm({
      title: "Retry form",
      fields: [{ name: "First field", description: "Question A?" }],
    });

    let updateAttempts = 0;
    await page.route("**/api/trpc/form.updateForm**", async (route) => {
      updateAttempts += 1;
      if (updateAttempts === 1) {
        await route.abort("failed");
        return;
      }
      await route.continue();
    });

    await page.goto(`/forms/${formId}`);
    const title = page.getByPlaceholder("Page Heading");
    await title.waitFor({ state: "visible", timeout: 15_000 });
    await title.click();
    await title.press("End");
    await title.type(" — retry");

    const status = page.locator('.form-editor-topbar [aria-live="assertive"]');
    await expect(status).toContainText("Couldn't save", { timeout: 5_000 });
    await expect(title).toBeFocused();
    await expect(title).toHaveValue("Retry form — retry");

    await status.getByRole("button", { name: "Retry" }).click();
    await expect(status).toHaveCount(0, { timeout: 8_000 });
    await expect(title).toBeFocused();
    await expect
      .poll(async () => {
        const [row] = await db
          .select({ title: form.welcomeScreenTitle })
          .from(form)
          .where(eq(form.id, formId));
        return row?.title;
      })
      .toBe("Retry form — retry");
  });

  test("marks failed validation as invalid instead of saving forever", async ({
    page,
  }) => {
    const { formId } = await seedQuietAutosaveForm({
      fields: [{ name: "First field", description: "Question A?" }],
    });

    await page.goto(`/forms/${formId}`);
    const title = page.getByPlaceholder("Page Heading");
    await title.waitFor({ state: "visible", timeout: 15_000 });
    const nameInput = page.locator(".form-editor-topbar input").first();
    await expect(nameInput).toHaveValue("E2E quiet autosave");

    await nameInput.fill("");
    await nameInput.blur();

    const indicator = page.locator(
      '.form-editor-topbar [aria-live="assertive"]',
    );
    await expect(indicator).toContainText("Can't save until fixed", {
      timeout: 8_000,
    });
    await expect(
      indicator.getByRole("button", { name: "Retry" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Draft needs fixing", exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByRole("button", { name: "Saving changes…", exact: true }),
    ).toHaveCount(0);

    await nameInput.fill("Renamed form");
    await nameInput.blur();
    await expect(
      page.getByRole("button", { name: "Publish changes", exact: true }),
    ).toBeEnabled({ timeout: 10_000 });
    await expect(indicator).toHaveCount(0, { timeout: 8_000 });
  });

  test("does not publish while autosave has an error", async ({ page }) => {
    const { formId } = await seedQuietAutosaveForm({
      fields: [{ name: "First field", description: "Question A?" }],
    });

    await page.route("**/api/trpc/form.updateForm**", async (route) => {
      await route.abort("failed");
    });
    let publishRequests = 0;
    page.on("request", (request) => {
      if (request.url().includes("form.publish")) {
        publishRequests += 1;
      }
    });

    await page.goto(`/forms/${formId}`);
    const title = page.getByPlaceholder("Page Heading");
    await title.waitFor({ state: "visible", timeout: 15_000 });
    await title.click();
    await title.press("End");
    await title.type(" — blocked");

    const indicator = page.locator(
      '.form-editor-topbar [aria-live="assertive"]',
    );
    await expect(indicator).toContainText("Couldn't save", { timeout: 8_000 });

    const publishButton = page.getByRole("button", {
      name: "Publish changes",
      exact: true,
    });
    await expect(publishButton).toBeEnabled({ timeout: 8_000 });
    await publishButton.click();

    await expect(
      page.getByText(
        "Some changes couldn't be saved. Retry before publishing.",
      ),
    ).toBeVisible({ timeout: 8_000 });
    expect(publishRequests).toBe(0);
    await expect(publishButton).toBeEnabled({ timeout: 8_000 });
  });
});
