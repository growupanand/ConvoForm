import { db, eq } from "@convoform/db";
import { form, formField } from "@convoform/db/src/schema";
import { type Page, expect, test } from "@playwright/test";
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

test.describe("Quiet autosave", () => {
  test("keeps focus during a slow save, saves the latest text, and hides Saved", async ({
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
    const status = page.locator('.form-editor-topbar [aria-live="polite"]');
    await expect(status).toContainText("Saved", { timeout: 8_000 });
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

    await expect(status).toHaveAttribute("aria-hidden", "true", {
      timeout: 5_000,
    });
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

    const first = descriptions.nth(0);
    const second = descriptions.nth(1);
    const grip = second
      .locator('xpath=ancestor::div[contains(@class,"relative")][1]')
      .getByRole("button")
      .last();
    await grip.scrollIntoViewIfNeeded();
    await page.waitForTimeout(100);
    const firstBox = await first.boundingBox();
    const gripBox = await grip.boundingBox();
    if (!firstBox || !gripBox) {
      throw new Error("Missing bounding boxes for field drag");
    }

    await page.mouse.move(
      gripBox.x + gripBox.width / 2,
      gripBox.y + gripBox.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(firstBox.x + 80, firstBox.y + firstBox.height / 2, {
      steps: 12,
    });
    await page.mouse.move(firstBox.x + 80, firstBox.y - 8, { steps: 12 });
    await page.waitForTimeout(120);
    await page.mouse.up();
    await page.waitForTimeout(150);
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

    const status = page.locator('.form-editor-topbar [aria-live="polite"]');
    await expect(status).toContainText("Couldn't save", { timeout: 5_000 });
    await expect(title).toBeFocused();
    await expect(title).toHaveValue("Retry form — retry");

    await status.getByRole("button", { name: "Retry" }).click();
    await expect(status).toContainText("Saved", { timeout: 8_000 });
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
});
