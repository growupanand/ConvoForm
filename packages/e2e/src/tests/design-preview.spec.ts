import { db, eq } from "@convoform/db";
import type { FieldConfiguration } from "@convoform/db/src/schema";
import {
  fileUploadInputConfigSchema,
  videoInputConfigSchema,
} from "@convoform/db/src/schema";
import { form, formDesign, formField } from "@convoform/db/src/schema";
import { type Page, expect, test } from "@playwright/test";
import { getTestUserSession } from "../utils/auth";

type SeedField = {
  name: string;
  description: string;
  configuration: FieldConfiguration;
};

function textField(name: string, description: string): SeedField {
  return {
    name,
    description,
    configuration: {
      inputType: "text",
      inputConfiguration: {},
    },
  };
}

async function seedPreviewForm({
  fields,
  welcomeTitle = "Preview test form",
}: {
  fields: SeedField[];
  welcomeTitle?: string;
}) {
  const session = await getTestUserSession();

  const [savedForm] = await db
    .insert(form)
    .values({
      name: "E2E design preview",
      overview: "Collect answers for the E2E design preview test.",
      welcomeScreenTitle: welcomeTitle,
      welcomeScreenMessage: "Fill this short preview form.",
      welcomeScreenCTALabel: "Start",
      userId: session.id,
      organizationId: session.organizationId,
    })
    .returning({ id: form.id });

  if (!savedForm) {
    throw new Error("Could not create the E2E design preview form");
  }

  const savedFields = await db
    .insert(formField)
    .values(
      fields.map((field) => ({
        formId: savedForm.id,
        fieldName: field.name,
        fieldDescription: field.description,
        fieldConfiguration: field.configuration,
      })),
    )
    .returning({ id: formField.id });

  await db
    .update(form)
    .set({ formFieldsOrders: savedFields.map((field) => field.id) })
    .where(eq(form.id, savedForm.id));

  return { formId: savedForm.id };
}

function trackPreviewRequests(page: Page) {
  const hits = {
    conversation: [] as string[],
    media: [] as string[],
    designWrites: [] as string[],
  };

  const listener = (request: import("@playwright/test").Request) => {
    const url = request.url();
    if (url.includes("/api/conversation")) {
      hits.conversation.push(url);
    }
    if (
      /fileUpload\.uploadFile|video\.(createUpload|completeUpload)|\/api\/(video|file)/i.test(
        url,
      )
    ) {
      hits.media.push(url);
    }
    if (request.method() !== "GET" && /formDesign\.(create|patch)/i.test(url)) {
      hits.designWrites.push(url);
    }
  };

  page.on("request", listener);

  return {
    hits,
    stop: () => page.off("request", listener),
  };
}

async function choosePreviewStep(page: Page, name: RegExp) {
  await page.getByTestId("preview-step-picker").click();
  const picker = page
    .getByTestId("preview-step-picker")
    .locator("xpath=ancestor::details");
  await picker.getByRole("button", { name }).click();
}

test.describe("Design preview", () => {
  test("walks through sample questions locally with inert media and no API or media requests", async ({
    page,
  }) => {
    test.setTimeout(180_000);

    const { formId } = await seedPreviewForm({
      fields: [
        textField("Your name", "What should we call you?"),
        {
          name: "ID document",
          description: "Upload your ID",
          configuration: {
            inputType: "fileUpload",
            inputConfiguration: fileUploadInputConfigSchema.parse({}),
          },
        },
        {
          name: "Intro video",
          description: "Record a quick intro",
          configuration: {
            inputType: "video",
            inputConfiguration: videoInputConfigSchema.parse({}),
          },
        },
      ],
    });

    await page.addInitScript(() => {
      const tracker = window as unknown as {
        __designPreviewMediaCalls?: string[];
      };
      tracker.__designPreviewMediaCalls = [];
      const mediaDevices = navigator.mediaDevices;
      if (mediaDevices) {
        Object.defineProperty(mediaDevices, "getUserMedia", {
          configurable: true,
          value: async () => {
            tracker.__designPreviewMediaCalls?.push("getUserMedia");
            throw new Error("Media capture is not allowed in design preview");
          },
        });
      }
    });

    let fileChooserOpened = false;
    page.on("filechooser", () => {
      fileChooserOpened = true;
    });
    const tracking = trackPreviewRequests(page);

    try {
      await page.goto(`/forms/${formId}`);

      await expect(
        page
          .locator("#welcome-screen")
          .getByRole("heading", { name: "Preview test form" }),
      ).toBeVisible({ timeout: 30_000 });
      await expect(page.getByTestId("preview-step-picker")).toBeVisible({
        timeout: 30_000,
      });

      const preview = page.getByTestId("form-preview");
      await page
        .locator("#welcome-screen")
        .getByRole("button", { name: "Start" })
        .click();

      // Sample question text is shown immediately, without the live typing
      // animation, and the answer input is ready right away.
      await expect(preview.getByText("What should we call you?")).toBeVisible({
        timeout: 5_000,
      });
      const textarea = preview.getByPlaceholder("Type here...");
      await expect(textarea).toBeVisible();

      // Design preview has no validation: submitting an empty text answer
      // still advances locally.
      await textarea.press("Enter");
      await expect(preview.getByText("Upload your ID")).toBeVisible({
        timeout: 5_000,
      });

      // File upload controls stay visible but inert; the sample Continue
      // button advances locally.
      await expect(page.locator("#file-input")).toBeDisabled();
      await expect(
        page.getByRole("button", { name: "Upload File" }),
      ).toBeDisabled();
      await expect(
        page.getByText("Drop your file here, or click to browse"),
      ).toBeVisible();
      await page.getByTestId("design-preview-continue").click();

      await expect(preview.getByText("Record a quick intro")).toBeVisible({
        timeout: 5_000,
      });
      const videoPreview = page.locator('[data-video-state="design-preview"]');
      await expect(videoPreview).toBeVisible({ timeout: 10_000 });
      await expect(videoPreview.getByRole("button").first()).toBeDisabled();
      await page.getByTestId("design-preview-continue").click();

      await expect(
        page.getByRole("heading", {
          name: "Thank you for filling the form.",
        }),
      ).toBeVisible({ timeout: 5_000 });

      await page.waitForTimeout(300);

      expect(tracking.hits.conversation).toEqual([]);
      expect(tracking.hits.media).toEqual([]);
      expect(tracking.hits.designWrites).toEqual([]);
      expect(fileChooserOpened).toBe(false);
      expect(
        await page.evaluate(
          () =>
            (
              window as unknown as {
                __designPreviewMediaCalls?: string[];
              }
            ).__designPreviewMediaCalls ?? [],
        ),
      ).toEqual([]);

      // Opening and navigating the design preview must not create missing
      // FormDesign rows.
      const designs = await db
        .select()
        .from(formDesign)
        .where(eq(formDesign.formId, formId));
      expect(designs).toHaveLength(0);
    } finally {
      tracking.stop();
      await db.delete(form).where(eq(form.id, formId));
    }
  });

  test("updates the preview and picker from unsaved draft edits and clears cancelled field edits", async ({
    page,
  }) => {
    test.setTimeout(180_000);

    const { formId } = await seedPreviewForm({
      fields: [
        textField("First field", "Ask first"),
        textField("Second field", "Ask second"),
      ],
    });

    try {
      await page.goto(`/forms/${formId}`);
      await expect(
        page
          .locator("#welcome-screen")
          .getByRole("heading", { name: "Preview test form" }),
      ).toBeVisible({ timeout: 30_000 });

      // Unsaved welcome copy updates the preview immediately.
      const titleInput = page.getByPlaceholder("Page Heading");
      await titleInput.fill("Live draft title");
      await expect(
        page
          .locator("#welcome-screen")
          .getByRole("heading", { name: "Live draft title" }),
      ).toBeVisible({ timeout: 5_000 });

      const preview = page.getByTestId("form-preview");
      await page
        .locator("#welcome-screen")
        .getByRole("button", { name: "Start" })
        .click();
      await expect(preview.getByText("Ask first")).toBeVisible({
        timeout: 5_000,
      });

      // Inline field description edits update the sample question before
      // autosave runs.
      const descriptionInput = page
        .locator('textarea[placeholder="Field description"]')
        .first();
      await descriptionInput.fill("Edited first question");
      await expect(preview.getByText("Edited first question")).toBeVisible({
        timeout: 5_000,
      });

      // Field configuration edits update the rendered input immediately while
      // keeping the current field selected.
      const firstFieldRow = descriptionInput.locator(
        "xpath=ancestor::div[contains(@class,'relative')][1]",
      );
      await firstFieldRow.getByRole("button").first().click();
      await expect(page.getByText("Edit form field")).toBeVisible();
      await page.getByRole("combobox", { name: "Input type" }).click();
      await page.getByRole("option", { name: "Rating", exact: true }).click();

      await expect(
        preview.locator('button[aria-label="Rate 1 out of 5"]'),
      ).toBeVisible({ timeout: 5_000 });
      await expect(preview.getByText("Edited first question")).toBeVisible();

      // Cancelling the field sheet restores the saved text input in the
      // preview and resets the sheet for the next open.
      await page.keyboard.press("Escape");
      await expect(page.getByText("Edit form field")).toHaveCount(0);
      await expect(
        preview.locator('button[aria-label="Rate 1 out of 5"]'),
      ).toHaveCount(0);
      await expect(preview.getByPlaceholder("Type here...")).toBeVisible();

      await firstFieldRow.getByRole("button").first().click();
      await expect(
        page.getByRole("combobox", { name: "Input type" }),
      ).toContainText("Text");
      await page.keyboard.press("Escape");

      // Unsaved ending copy reaches the ending screen live.
      await page.getByText("Ending screen", { exact: true }).first().click();
      await expect(
        preview.getByRole("heading", {
          name: "Thank you for filling the form.",
        }),
      ).toBeVisible({ timeout: 5_000 });
      await page.locator("#showCustomEndScreenMessageSwitch").click();
      const endMessage = page.locator(
        'textarea[placeholder="Thank you for filling the form!"]',
      );
      await expect(endMessage).toBeVisible({ timeout: 5_000 });
      await endMessage.fill("Thanks from the draft");
      await expect(
        preview.getByRole("heading", { name: "Thanks from the draft" }),
      ).toBeVisible({ timeout: 5_000 });
    } finally {
      await db.delete(form).where(eq(form.id, formId));
    }
  });

  test("creates a missing design row only when Save design is clicked", async ({
    page,
  }) => {
    test.setTimeout(180_000);

    const { formId } = await seedPreviewForm({
      fields: [textField("First field", "Ask first")],
    });
    const tracking = trackPreviewRequests(page);

    try {
      await page.goto(`/forms/${formId}`);
      const previewStart = page
        .locator("#welcome-screen")
        .getByRole("button", { name: "Start" });
      await expect(previewStart).toBeVisible({ timeout: 30_000 });

      await page.getByTestId("design-customize-screen").click();
      await page.getByRole("tab", { name: "Colors" }).click();
      const buttonColor = page.getByTestId("design-color-buttonColor");
      await buttonColor.fill("#16A34A");
      await buttonColor.blur();
      await expect(previewStart).toHaveCSS(
        "background-color",
        "rgb(22, 163, 74)",
        { timeout: 5_000 },
      );

      // Editing the design preview still writes nothing until Save.
      expect(tracking.hits.designWrites).toEqual([]);
      const createResponse = page.waitForResponse(
        (response) =>
          response.url().includes("formDesign.create") && response.ok(),
        { timeout: 20_000 },
      );
      await page.getByTestId("design-save-changes").click();
      await createResponse;
      await expect(page.getByTestId("design-save-changes")).toHaveCount(0);

      const rows = await db
        .select()
        .from(formDesign)
        .where(eq(formDesign.formId, formId));
      expect(rows).toHaveLength(1);
      expect(rows[0]?.screenType).toBe("landing-screen");
      expect(rows[0]?.useDefaultDesign).toBe(false);

      await page.reload();
      await expect(
        page.locator("#welcome-screen").getByRole("button", { name: "Start" }),
      ).toHaveCSS("background-color", "rgb(22, 163, 74)", {
        timeout: 30_000,
      });
    } finally {
      tracking.stop();
      await db.delete(form).where(eq(form.id, formId));
    }
  });

  test("keeps unsaved design and copy drafts across preview mode switches and starts a fresh AI test from the ending screen", async ({
    page,
  }) => {
    test.setTimeout(180_000);

    const { formId } = await seedPreviewForm({
      fields: [
        textField("First field", "Ask first"),
        textField("Second field", "Ask second"),
      ],
    });
    const tracking = trackPreviewRequests(page);

    try {
      await page.goto(`/forms/${formId}`);
      const previewStart = page
        .locator("#welcome-screen")
        .getByRole("button", { name: "Start" });
      await expect(previewStart).toBeVisible({ timeout: 30_000 });

      await page.getByTestId("design-customize-screen").click();
      await page.getByRole("tab", { name: "Colors" }).click();
      const buttonColor = page.getByTestId("design-color-buttonColor");
      await buttonColor.fill("#E11D48");
      await buttonColor.blur();
      await expect(previewStart).toHaveCSS(
        "background-color",
        "rgb(225, 29, 72)",
        { timeout: 5_000 },
      );
      const saveButton = page.getByTestId("design-save-changes");
      await expect(saveButton).toBeVisible();

      const autoSaveResponse = page.waitForResponse(
        (response) =>
          response.url().includes("form.updateForm") && response.ok(),
        { timeout: 15_000 },
      );
      const titleInput = page.getByPlaceholder("Page Heading");
      await titleInput.fill("Draft title stays");

      // Switch modes immediately so the pending autosave must survive the
      // provider update.
      await page.getByRole("button", { name: "Test with AI" }).click();
      await expect(
        page.getByRole("button", { name: "Back to design preview" }),
      ).toBeVisible();
      await autoSaveResponse;

      await expect(buttonColor).toHaveValue("#E11D48");
      await expect(saveButton).toBeVisible();
      await expect(titleInput).toHaveValue("Draft title stays");

      await page
        .getByRole("button", { name: "Back to design preview" })
        .click();
      await expect(
        page.getByRole("button", { name: "Test with AI" }),
      ).toBeVisible();
      await expect(previewStart).toHaveCSS(
        "background-color",
        "rgb(225, 29, 72)",
        { timeout: 5_000 },
      );
      await expect(
        page
          .locator("#welcome-screen")
          .getByRole("heading", { name: "Draft title stays" }),
      ).toBeVisible();
      await expect(saveButton).toBeVisible();

      // Jump the design preview to the ending screen, then switch to the AI
      // preview: it must land on the welcome screen and not auto-start a
      // conversation.
      await choosePreviewStep(page, /Ending screen/);
      const preview = page.getByTestId("form-preview");
      await expect(
        preview.getByRole("heading", {
          name: "Thank you for filling the form.",
        }),
      ).toBeVisible({ timeout: 5_000 });

      const conversationRequestsBeforeSwitch =
        tracking.hits.conversation.length;
      await page.getByRole("button", { name: "Test with AI" }).click();
      await expect(
        page.getByRole("button", { name: "Back to design preview" }),
      ).toBeVisible();
      await expect(
        page.locator("#welcome-screen").getByRole("heading"),
      ).toBeVisible({ timeout: 5_000 });
      await page.waitForTimeout(300);
      expect(tracking.hits.conversation.length).toBe(
        conversationRequestsBeforeSwitch,
      );
      // The unsaved design draft still applies after the second switch.
      await expect(buttonColor).toHaveValue("#E11D48");
      await expect(saveButton).toBeVisible();

      // Clicking Start now starts a fresh live AI test.
      const conversationResponse = page.waitForResponse(
        (response) =>
          response.url().includes("/api/conversation") &&
          response.request().method() === "POST",
        { timeout: 30_000 },
      );
      await page
        .locator("#welcome-screen")
        .getByRole("button", { name: "Start" })
        .click();
      const response = await conversationResponse;
      expect(response.ok()).toBeTruthy();
    } finally {
      tracking.stop();
      await db.delete(form).where(eq(form.id, formId));
    }
  });
});
