import { db, eq } from "@convoform/db";
import type { RepeatableGroupInputConfig } from "@convoform/db/src/schema";
import { form, formField } from "@convoform/db/src/schema";
import { expect, test } from "@playwright/test";
import {
  addTextField,
  createBlankForm,
  removeDefaultBlankField,
} from "../agent/helpers/formUi";
import { getTestUserSession } from "../utils/auth";

const GROUP_CONFIG: RepeatableGroupInputConfig = {
  childFields: [
    { name: "Name", inputType: "text" },
    { name: "Phone", inputType: "phone" },
    { name: "Email", inputType: "email" },
  ],
  minEntries: 1,
  maxEntries: 4,
  preset: "contacts",
};

async function seedGroupForm() {
  const session = await getTestUserSession();

  const [savedForm] = await db
    .insert(form)
    .values({
      name: "E2E repeatable group",
      overview: "Collect referral contacts for the E2E repeatable group test.",
      welcomeScreenTitle: "Referral contacts",
      welcomeScreenMessage: "Add the people you are referring.",
      welcomeScreenCTALabel: "Start",
      userId: session.id,
      organizationId: session.organizationId,
      isPublished: true,
      publishedAt: new Date(),
    })
    .returning({ id: form.id });

  if (!savedForm) {
    throw new Error("Could not create the E2E form");
  }

  const [savedField] = await db
    .insert(formField)
    .values({
      formId: savedForm.id,
      fieldName: "Referral contacts",
      fieldDescription: "Add the people you are referring",
      fieldConfiguration: {
        inputType: "repeatableGroup",
        inputConfiguration: GROUP_CONFIG,
      },
    })
    .returning({ id: formField.id });

  if (!savedField) {
    throw new Error("Could not create the E2E group field");
  }

  await db
    .update(form)
    .set({ formFieldsOrders: [savedField.id] })
    .where(eq(form.id, savedForm.id));

  return { formId: savedForm.id, fieldId: savedField.id };
}

async function fillEntry(
  page: import("@playwright/test").Page,
  entry: { name: string; phone: string; email: string },
) {
  await page.getByLabel("Name").fill(entry.name);
  await page.getByLabel("Phone").fill(entry.phone);
  await page.getByLabel("Email").fill(entry.email);
}

async function openFirstFieldEditor(page: import("@playwright/test").Page) {
  const firstFieldRow = page
    .locator('textarea[placeholder="Field description"]')
    .first()
    .locator("xpath=ancestor::div[contains(@class,'relative')][1]");
  await firstFieldRow.getByRole("button").first().click();
  await expect(page.getByText("Edit form field")).toBeVisible();
}

test.describe("Repeatable group field", () => {
  test("editor can configure a Contacts repeatable group and warns before switching away", async ({
    page,
  }) => {
    const formId = await createBlankForm(page);

    try {
      await removeDefaultBlankField(page);
      await addTextField(page, {
        name: "Referral contacts",
        description: "Add the people you are referring",
      });

      await openFirstFieldEditor(page);

      await page.getByRole("combobox", { name: "Input type" }).click();
      await page.getByRole("option", { name: "Repeatable group" }).click();
      await expect(
        page.getByText("Child fields", { exact: true }),
      ).toBeVisible();

      await page.getByRole("combobox", { name: "Start from" }).click();
      await page.getByRole("option", { name: "Contacts" }).click();

      const childNameInputs = page.locator('input[placeholder="e.g. Phone"]');
      await expect(childNameInputs.nth(0)).toHaveValue("Name");
      await expect(childNameInputs.nth(1)).toHaveValue("Phone");
      await expect(childNameInputs.nth(2)).toHaveValue("Email");

      await page.getByRole("button", { name: "Save", exact: true }).click();

      // Switching away from the group asks for confirmation first.
      await openFirstFieldEditor(page);
      await expect(
        page.getByRole("combobox", { name: "Input type" }),
      ).toContainText("Repeatable group");
      await page.getByRole("combobox", { name: "Input type" }).click();
      await page.getByRole("option", { name: "Text", exact: true }).click();
      await expect(
        page.getByText(
          "This removes the group's fields (child fields and min/max).",
        ),
      ).toBeVisible();
      await page.getByRole("button", { name: "Cancel" }).click();

      await page.keyboard.press("Escape");
    } finally {
      await db.delete(form).where(eq(form.id, formId));
    }
  });

  test("adds, edits, removes and submits entries, then shows them in the responses table and CSV", async ({
    page,
  }) => {
    const { formId } = await seedGroupForm();

    try {
      await page.goto(`/view/${formId}`);
      await page.getByRole("button", { name: "Start" }).click();

      await expect(page.getByText("Quick entry")).toBeVisible({
        timeout: 30_000,
      });
      await expect(
        page.getByRole("heading", {
          name: "Add the people you are referring",
        }),
      ).toBeVisible();

      await fillEntry(page, {
        name: "Rahul",
        phone: "+91 98765 43210",
        email: "rahul@example.com",
      });
      await page.getByRole("button", { name: "Save entry" }).click();
      await expect(page.getByText("Rahul", { exact: true })).toBeVisible();

      await fillEntry(page, {
        name: "Priya",
        phone: "9876543210",
        email: "priya@example.com",
      });
      await page.getByRole("button", { name: "Save entry" }).click();
      await expect(page.getByText("Priya", { exact: true })).toBeVisible();

      // Review state offers another entry and a Continue action.
      await page.getByRole("button", { name: "I'm done adding" }).click();
      await expect(
        page.getByRole("button", { name: "Continue" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Add another" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Add another" }).click();

      // Edit the second entry.
      await page.getByRole("button", { name: "Edit Priya" }).click();
      await page.getByLabel("Email").fill("priya.updated@example.com");
      await page.getByRole("button", { name: "Save changes" }).click();

      // Inline validation on the fresh entry.
      await fillEntry(page, {
        name: "Amit",
        phone: "9876543210",
        email: "not-an-email",
      });
      await page.getByRole("button", { name: "Save entry" }).click();
      await expect(page.getByText("Enter a valid email address")).toBeVisible();

      // Remove the aborted row and finish with the two saved entries.
      await page.getByRole("button", { name: "Remove Priya" }).click();
      await page.getByRole("button", { name: "I'm done adding" }).click();
      await page.getByRole("button", { name: "Continue" }).click();

      await expect(
        page.getByRole("heading", { name: "Thank you for filling the form." }),
      ).toBeVisible({ timeout: 30_000 });

      await page.goto(`/forms/${formId}/conversations/table`);

      const summary = page.getByText("1 entry", { exact: true }).first();
      await expect(summary).toBeVisible({ timeout: 30_000 });
      await summary.click();
      await expect(page.getByText("Rahul", { exact: true })).toBeVisible();

      const downloadPromise = page.waitForEvent("download");
      await page.getByRole("button", { name: "Export CSV" }).click();
      const download = await downloadPromise;
      const stream = await download.createReadStream();
      let csv = "";
      for await (const chunk of stream) {
        csv += chunk.toString();
      }

      expect(csv).toContain("Referral contacts");
      expect(csv).toContain('""Name""');
      expect(csv).toContain("Rahul");

      await page
        .getByRole("button", { name: "More CSV export options" })
        .click();
      const expandedDownloadPromise = page.waitForEvent("download");
      await page
        .getByRole("menuitem", { name: /Export CSV with expanded groups/ })
        .click();
      const expandedDownload = await expandedDownloadPromise;
      const expandedStream = await expandedDownload.createReadStream();
      let expandedCsv = "";
      for await (const chunk of expandedStream) {
        expandedCsv += chunk.toString();
      }

      expect(expandedCsv).toContain('"Referral contacts 1 - Name"');
      expect(expandedCsv).toContain('"Referral contacts 1 - Phone"');
      expect(expandedCsv).toContain('"Referral contacts 1 - Email"');
      expect(expandedCsv).toContain('"Rahul"');
      expect(expandedCsv).not.toContain('""Name""');
    } finally {
      await db.delete(form).where(eq(form.id, formId));
    }
  });
});
