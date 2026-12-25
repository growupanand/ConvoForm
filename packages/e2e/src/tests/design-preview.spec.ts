import { db, eq } from "@convoform/db";
import type { FieldConfiguration } from "@convoform/db/src/schema";
import {
  fileUploadInputConfigSchema,
  photoInputConfigSchema,
  repeatableGroupInputConfigSchema,
  videoInputConfigSchema,
} from "@convoform/db/src/schema";
import {
  conversation,
  fileUpload,
  form,
  formDesign,
  formField,
} from "@convoform/db/src/schema";
import { type Page, expect, test } from "@playwright/test";
import { openQuestionsEditor } from "../agent/helpers/formUi";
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
  enabledLanguages = [],
  endScreenMessage,
}: {
  fields: SeedField[];
  welcomeTitle?: string;
  enabledLanguages?: ("en" | "hi")[];
  endScreenMessage?: string;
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
      enabledLanguages,
      showCustomEndScreenMessage: !!endScreenMessage,
      customEndScreenMessage: endScreenMessage ?? null,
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

  return {
    formId: savedForm.id,
    fieldIds: savedFields.map((field) => field.id),
    organizationId: session.organizationId,
  };
}

function trackPreviewRequests(page: Page) {
  const hits = {
    conversation: [] as string[],
    preview: [] as string[],
    media: [] as string[],
    designWrites: [] as string[],
  };

  const listener = (request: import("@playwright/test").Request) => {
    const url = request.url();
    if (url.includes("/api/conversation")) {
      hits.conversation.push(url);
    }
    if (url.includes("/api/preview/conversation")) {
      hits.preview.push(url);
    }
    if (
      /fileUpload\.uploadFile|video\.(createUpload|completeUpload)|photo\.(createUpload|completeUpload)|\/api\/(video|photo|file)/i.test(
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

function fieldIdAt(fieldIds: string[], index: number): string {
  const fieldId = fieldIds[index];
  if (!fieldId) {
    throw new Error(`Seeded form is missing field id at index ${index}`);
  }
  return fieldId;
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
        {
          name: "ID photo",
          description: "Take a clear photo of your ID",
          configuration: {
            inputType: "photo",
            inputConfiguration: photoInputConfigSchema.parse({}),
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
        preview.getByText("Take a clear photo of your ID"),
      ).toBeVisible({
        timeout: 5_000,
      });
      const photoPreview = page.locator('[data-photo-state="design-preview"]');
      await expect(photoPreview).toBeVisible({ timeout: 10_000 });
      await expect(
        photoPreview.getByRole("button", { name: "Take photo" }),
      ).toBeDisabled();
      await expect(
        photoPreview.getByRole("button", { name: "Upload photo" }),
      ).toBeDisabled();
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

      // Clicking Start now starts a fresh stateless AI test.
      const previewRequestPromise = page.waitForRequest(
        (request) =>
          request.url().includes("/api/preview/conversation") &&
          request.method() === "POST",
        { timeout: 30_000 },
      );
      const previewResponsePromise = page.waitForResponse(
        (response) =>
          response.url().includes("/api/preview/conversation") &&
          response.request().method() === "POST",
        { timeout: 30_000 },
      );
      await page
        .locator("#welcome-screen")
        .getByRole("button", { name: "Start" })
        .click();
      const previewRequestBody = JSON.parse(
        (await previewRequestPromise).postData() ?? "{}",
      );
      const response = await previewResponsePromise;
      expect(response.ok()).toBeTruthy();
      expect(previewRequestBody.type).toBe("new");
      expect(previewRequestBody.draft.formDraft.welcomeScreenTitle).toBe(
        "Draft title stays",
      );
      await expect(preview.getByText("What is your name?")).toBeVisible({
        timeout: 30_000,
      });

      await page.waitForTimeout(300);
      expect(tracking.hits.conversation.length).toBe(
        conversationRequestsBeforeSwitch,
      );
      const createdConversations = await db
        .select({ id: conversation.id })
        .from(conversation)
        .where(eq(conversation.formId, formId));
      expect(createdConversations).toHaveLength(0);
    } finally {
      tracking.stop();
      await db.delete(form).where(eq(form.id, formId));
    }
  });

  test("Test with AI completes a stateless conversation, skips media, and switches language on the welcome screen", async ({
    page,
  }) => {
    test.setTimeout(180_000);

    const { formId, fieldIds, organizationId } = await seedPreviewForm({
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
        {
          name: "ID photo",
          description: "Take a clear photo of your ID",
          configuration: {
            inputType: "photo",
            inputConfiguration: photoInputConfigSchema.parse({}),
          },
        },
      ],
      enabledLanguages: ["hi"],
      endScreenMessage: "Preview finished",
    });
    const [textFieldId, fileFieldId, videoFieldId, photoFieldId] = fieldIds;
    if (!textFieldId || !fileFieldId || !videoFieldId || !photoFieldId) {
      throw new Error("Seeded form is missing preview fields");
    }

    await page.addInitScript(() => {
      const tracker = window as unknown as {
        __previewMediaCalls?: string[];
        __previewSocketMessages?: string[];
      };
      tracker.__previewMediaCalls = [];
      tracker.__previewSocketMessages = [];
      const mediaDevices = navigator.mediaDevices;
      if (mediaDevices) {
        Object.defineProperty(mediaDevices, "getUserMedia", {
          configurable: true,
          value: async () => {
            tracker.__previewMediaCalls?.push("getUserMedia");
            throw new Error("Media capture is not allowed in preview");
          },
        });
      }
      const originalSend = WebSocket.prototype.send;
      WebSocket.prototype.send = function patchedSend(data) {
        try {
          if (typeof data === "string") {
            tracker.__previewSocketMessages?.push(data);
          }
        } catch {
          // Tracking must never break the socket.
        }
        return originalSend.call(this, data);
      };
    });

    let fileChooserOpened = false;
    page.on("filechooser", () => {
      fileChooserOpened = true;
    });
    const tracking = trackPreviewRequests(page);
    const filesBefore = await db
      .select({ id: fileUpload.id })
      .from(fileUpload)
      .where(eq(fileUpload.organizationId, organizationId));

    try {
      await page.goto(`/forms/${formId}`);
      await expect(
        page
          .locator("#welcome-screen")
          .getByRole("heading", { name: "Preview test form" }),
      ).toBeVisible({ timeout: 30_000 });

      await page.getByRole("button", { name: "Test with AI" }).click();
      await expect(
        page.getByRole("button", { name: "Back to design preview" }),
      ).toBeVisible();

      // Switch language on the welcome screen before starting the test.
      const hindiButton = page.locator('button[lang="hi"]');
      await expect(hindiButton).toBeVisible({ timeout: 10_000 });
      await hindiButton.click();
      await expect(hindiButton).toHaveAttribute("aria-pressed", "true");

      const newRequestPromise = page.waitForRequest(
        (request) =>
          request.url().includes("/api/preview/conversation") &&
          request.method() === "POST",
        { timeout: 30_000 },
      );
      const newResponsePromise = page.waitForResponse(
        (response) =>
          response.url().includes("/api/preview/conversation") &&
          response.request().method() === "POST",
        { timeout: 30_000 },
      );
      await page
        .locator("#welcome-screen")
        .getByRole("button", { name: "Start" })
        .click();
      const newRequestBody = JSON.parse(
        (await newRequestPromise).postData() ?? "{}",
      );
      const newResponse = await newResponsePromise;
      expect(newResponse.ok()).toBeTruthy();
      expect(newRequestBody).toMatchObject({
        type: "new",
        formId,
        language: "hi",
      });

      const preview = page.getByTestId("form-preview");
      await expect(preview.getByText("What is your name?")).toBeVisible({
        timeout: 30_000,
      });

      // The viewer UI is localized to Hindi after switching language.
      const answerInput = preview.locator("textarea").first();
      await expect(answerInput).toBeVisible({ timeout: 30_000 });
      await answerInput.fill("Ada Lovelace");

      const textRequestPromise = page.waitForRequest(
        (request) =>
          request.url().includes("/api/preview/conversation") &&
          request.method() === "POST",
        { timeout: 30_000 },
      );
      const textResponsePromise = page.waitForResponse(
        (response) =>
          response.url().includes("/api/preview/conversation") &&
          response.request().method() === "POST",
        { timeout: 30_000 },
      );
      await answerInput.press("Enter");
      const textRequestBody = JSON.parse(
        (await textRequestPromise).postData() ?? "{}",
      );
      expect((await textResponsePromise).ok()).toBeTruthy();
      expect(textRequestBody).toMatchObject({
        type: "existing",
        formId,
        answerText: "Ada Lovelace",
        state: {
          formId,
          currentFieldId: textFieldId,
          metaData: { language: "hi" },
        },
      });
      expect(textRequestBody.state.transcript).toHaveLength(1);
      expect(textRequestBody.state.transcript[0]).toMatchObject({
        role: "assistant",
        content: "What is your name?",
      });

      // File upload is inert in AI test mode; Continue sends the placeholder.
      await expect(page.locator("#file-input")).toBeDisabled();
      await expect(preview.locator('button[type="submit"]')).toBeDisabled();
      const fileRequestPromise = page.waitForRequest(
        (request) =>
          request.url().includes("/api/preview/conversation") &&
          request.method() === "POST",
        { timeout: 30_000 },
      );
      const fileResponsePromise = page.waitForResponse(
        (response) =>
          response.url().includes("/api/preview/conversation") &&
          response.request().method() === "POST",
        { timeout: 30_000 },
      );
      await page.getByTestId("design-preview-continue").click();
      const fileRequestBody = JSON.parse(
        (await fileRequestPromise).postData() ?? "{}",
      );
      expect((await fileResponsePromise).ok()).toBeTruthy();
      expect(fileRequestBody).toMatchObject({
        type: "existing",
        answerText: "Design preview sample answer",
        state: { currentFieldId: fileFieldId },
      });
      expect(fileRequestBody.state.fieldValue[textFieldId]).toBe(
        "Ada Lovelace",
      );

      // Video is inert too; its placeholder is stored and advances to the
      // photo field.
      const videoPreview = page.locator('[data-video-state="design-preview"]');
      await expect(videoPreview).toBeVisible({ timeout: 15_000 });
      await expect(videoPreview.getByRole("button").first()).toBeDisabled();
      const videoRequestPromise = page.waitForRequest(
        (request) =>
          request.url().includes("/api/preview/conversation") &&
          request.method() === "POST",
        { timeout: 30_000 },
      );
      const videoResponsePromise = page.waitForResponse(
        (response) =>
          response.url().includes("/api/preview/conversation") &&
          response.request().method() === "POST",
        { timeout: 30_000 },
      );
      await page.getByTestId("design-preview-continue").click();
      const videoRequestBody = JSON.parse(
        (await videoRequestPromise).postData() ?? "{}",
      );
      expect((await videoResponsePromise).ok()).toBeTruthy();
      expect(videoRequestBody).toMatchObject({
        type: "existing",
        answerText: "Design preview sample answer",
        state: { currentFieldId: videoFieldId },
      });
      expect(videoRequestBody.state.fieldValue[fileFieldId]).toBe(
        "Design preview sample answer",
      );

      // Photo is inert too; its placeholder is stored and the form completes.
      // Its buttons use the Hindi labels chosen on the welcome screen.
      const photoPreview = page.locator('[data-photo-state="design-preview"]');
      await expect(photoPreview).toBeVisible({ timeout: 15_000 });
      await expect(
        photoPreview.getByRole("button", { name: "फ़ोटो लें" }),
      ).toBeDisabled();
      await expect(
        photoPreview.getByRole("button", { name: "फ़ोटो अपलोड करें" }),
      ).toBeDisabled();
      const photoRequestPromise = page.waitForRequest(
        (request) =>
          request.url().includes("/api/preview/conversation") &&
          request.method() === "POST",
        { timeout: 30_000 },
      );
      const photoResponsePromise = page.waitForResponse(
        (response) =>
          response.url().includes("/api/preview/conversation") &&
          response.request().method() === "POST",
        { timeout: 30_000 },
      );
      await page.getByTestId("design-preview-continue").click();
      const photoRequestBody = JSON.parse(
        (await photoRequestPromise).postData() ?? "{}",
      );
      expect((await photoResponsePromise).ok()).toBeTruthy();
      expect(photoRequestBody).toMatchObject({
        type: "existing",
        answerText: "Design preview sample answer",
        state: { currentFieldId: photoFieldId },
      });
      expect(photoRequestBody.state.fieldValue[videoFieldId]).toBe(
        "Design preview sample answer",
      );

      await expect(
        page.getByRole("heading", { name: "Preview finished" }),
      ).toBeVisible({ timeout: 15_000 });

      await page.waitForTimeout(300);
      expect(tracking.hits.conversation).toEqual([]);
      expect(tracking.hits.preview.length).toBeGreaterThanOrEqual(5);
      expect(tracking.hits.media).toEqual([]);
      expect(fileChooserOpened).toBe(false);
      expect(
        await page.evaluate(
          () =>
            (
              window as unknown as {
                __previewMediaCalls?: string[];
              }
            ).__previewMediaCalls ?? [],
        ),
      ).toEqual([]);
      const socketMessages = await page.evaluate(
        () =>
          (
            window as unknown as {
              __previewSocketMessages?: string[];
            }
          ).__previewSocketMessages ?? [],
      );
      expect(
        socketMessages.filter(
          (message) =>
            message.includes("conversation:started") ||
            message.includes("conversation:stopped"),
        ),
      ).toEqual([]);

      const createdConversations = await db
        .select({ id: conversation.id })
        .from(conversation)
        .where(eq(conversation.formId, formId));
      expect(createdConversations).toHaveLength(0);
      const filesAfter = await db
        .select({ id: fileUpload.id })
        .from(fileUpload)
        .where(eq(fileUpload.organizationId, organizationId));
      expect(filesAfter).toHaveLength(filesBefore.length);
    } finally {
      tracking.stop();
      await db.delete(form).where(eq(form.id, formId));
    }
  });

  test("previews a field question using unsaved sheet values with cache, regenerate and repeatable groups", async ({
    page,
  }) => {
    test.setTimeout(180_000);

    const { formId, fieldIds } = await seedPreviewForm({
      fields: [
        textField("Your name", "What should we call you?"),
        {
          name: "Contacts",
          description: "Add people to contact",
          configuration: {
            inputType: "repeatableGroup",
            inputConfiguration: repeatableGroupInputConfigSchema.parse({
              childFields: [{ name: "Name", inputType: "text" }],
              minEntries: 1,
              maxEntries: 2,
            }),
          },
        },
      ],
    });

    const firstFieldId = fieldIdAt(fieldIds, 0);
    const groupFieldId = fieldIdAt(fieldIds, 1);

    try {
      await page.goto(`/forms/${formId}`);
      await openQuestionsEditor(page);
      const inlineDescriptions = page.locator(
        'textarea[placeholder="Field description"]',
      );
      await expect(inlineDescriptions.first()).toBeVisible({
        timeout: 30_000,
      });

      let previewRequestCount = 0;
      page.on("request", (request) => {
        if (
          request.url().includes("/api/preview/conversation") &&
          request.method() === "POST"
        ) {
          previewRequestCount += 1;
        }
      });

      const firstFieldRow = inlineDescriptions
        .first()
        .locator("xpath=ancestor::div[contains(@class,'relative')][1]");
      await firstFieldRow.getByRole("button").first().click();
      const sheet = page.getByRole("dialog");
      await expect(sheet).toBeVisible({ timeout: 10_000 });

      const sheetDescription = sheet.getByLabel("Field description");
      await sheetDescription.fill("Tell us your nickname");

      const firstQuestionRequest = page.waitForRequest(
        (request) =>
          request.url().includes("/api/preview/conversation") &&
          request.method() === "POST",
        { timeout: 30_000 },
      );
      const firstQuestionResponse = page.waitForResponse(
        (response) =>
          response.url().includes("/api/preview/conversation") &&
          response.request().method() === "POST",
        { timeout: 30_000 },
      );
      await sheet.getByRole("button", { name: "Preview question" }).click();
      const firstQuestionBody = JSON.parse(
        (await firstQuestionRequest).postData() ?? "{}",
      );
      expect((await firstQuestionResponse).ok()).toBeTruthy();
      expect(firstQuestionBody).toMatchObject({
        type: "question",
        formId,
        fieldId: firstFieldId,
      });
      expect(
        firstQuestionBody.draft.fieldDrafts[firstFieldId].fieldDescription,
      ).toBe("Tell us your nickname");
      await expect(sheet.getByTestId("field-question-preview-text")).toHaveText(
        "What is your name?",
      );

      // Unchanged content reuses the session cache without a new request.
      const requestsBeforeCachedClick = previewRequestCount;
      await sheet.getByRole("button", { name: "Preview question" }).click();
      await page.waitForTimeout(300);
      expect(previewRequestCount).toBe(requestsBeforeCachedClick);
      await expect(sheet.getByTestId("field-question-preview-text")).toHaveText(
        "What is your name?",
      );

      // Regenerate bypasses the cache and makes a new request.
      const regenerateRequest = page.waitForRequest(
        (request) =>
          request.url().includes("/api/preview/conversation") &&
          request.method() === "POST",
        { timeout: 30_000 },
      );
      const regenerateResponse = page.waitForResponse(
        (response) =>
          response.url().includes("/api/preview/conversation") &&
          response.request().method() === "POST",
        { timeout: 30_000 },
      );
      await sheet.getByRole("button", { name: "Regenerate" }).click();
      await regenerateRequest;
      expect((await regenerateResponse).ok()).toBeTruthy();
      await expect(sheet.getByTestId("field-question-preview-text")).toHaveText(
        "What is your name?",
      );

      // Typing while the preview is open sends no requests: only blur does.
      const requestsBeforeTyping = previewRequestCount;
      await sheetDescription.fill("");
      await sheetDescription.pressSequentially(
        "Tell us your favourite colour",
        { delay: 15 },
      );
      await page.waitForTimeout(500);
      expect(previewRequestCount).toBe(requestsBeforeTyping);
      // The last question stays on screen, marked as stale, while editing.
      await expect(sheet.getByTestId("field-question-preview-text")).toHaveText(
        "What is your name?",
      );
      await expect(
        sheet.getByTestId("field-question-preview-stale"),
      ).toBeVisible();

      // Leaving the field with changed content sends exactly one request.
      const blurRequest = page.waitForRequest(
        (request) =>
          request.url().includes("/api/preview/conversation") &&
          request.method() === "POST",
        { timeout: 30_000 },
      );
      const blurResponse = page.waitForResponse(
        (response) =>
          response.url().includes("/api/preview/conversation") &&
          response.request().method() === "POST",
        { timeout: 30_000 },
      );
      await sheetDescription.press("Tab");
      const blurBody = JSON.parse((await blurRequest).postData() ?? "{}");
      expect((await blurResponse).ok()).toBeTruthy();
      expect(blurBody.draft.fieldDrafts[firstFieldId].fieldDescription).toBe(
        "Tell us your favourite colour",
      );
      expect(previewRequestCount).toBe(requestsBeforeTyping + 1);
      await expect(
        sheet.getByTestId("field-question-preview-stale"),
      ).toHaveCount(0);

      // Blurring again without editing sends nothing.
      const requestsAfterBlur = previewRequestCount;
      await sheetDescription.click();
      await sheetDescription.press("Tab");
      await page.waitForTimeout(500);
      expect(previewRequestCount).toBe(requestsAfterBlur);

      // Regenerate is an explicit request of its own.
      await expect(
        sheet.getByRole("button", { name: "Regenerate" }),
      ).toBeEnabled();
      const requestsBeforeRegenerate = previewRequestCount;
      const secondRegenerateRequest = page.waitForRequest(
        (request) =>
          request.url().includes("/api/preview/conversation") &&
          request.method() === "POST",
        { timeout: 30_000 },
      );
      await sheet.getByRole("button", { name: "Regenerate" }).click();
      await secondRegenerateRequest;
      expect(previewRequestCount).toBe(requestsBeforeRegenerate + 1);

      // Clearing the description shows the hint without calling the AI.
      const requestsBeforeEmpty = previewRequestCount;
      await sheetDescription.fill("");
      await expect(
        sheet.getByText(
          "Add a field name and description to preview the question.",
        ),
      ).toBeVisible({ timeout: 5_000 });
      await sheetDescription.press("Tab");
      await page.waitForTimeout(500);
      expect(previewRequestCount).toBe(requestsBeforeEmpty);

      await page.keyboard.press("Escape");
      await expect(page.getByText("Edit form field")).toHaveCount(0);

      // Repeatable groups return their formatted question without AI wording.
      const secondFieldRow = inlineDescriptions
        .nth(1)
        .locator("xpath=ancestor::div[contains(@class,'relative')][1]");
      await secondFieldRow.getByRole("button").first().click();
      const groupSheet = page.getByRole("dialog");
      await expect(groupSheet).toBeVisible({ timeout: 10_000 });
      const groupRequest = page.waitForRequest(
        (request) =>
          request.url().includes("/api/preview/conversation") &&
          request.method() === "POST",
        { timeout: 30_000 },
      );
      const groupResponse = page.waitForResponse(
        (response) =>
          response.url().includes("/api/preview/conversation") &&
          response.request().method() === "POST",
        { timeout: 30_000 },
      );
      await groupSheet
        .getByRole("button", { name: "Preview question" })
        .click();
      const groupBody = JSON.parse((await groupRequest).postData() ?? "{}");
      expect((await groupResponse).ok()).toBeTruthy();
      expect(groupBody).toMatchObject({
        type: "question",
        formId,
        fieldId: groupFieldId,
      });
      const groupQuestion = groupSheet.getByTestId(
        "field-question-preview-text",
      );
      await expect(groupQuestion).toContainText("Contacts");
      await expect(groupQuestion).toContainText("Add people to contact");
      await expect(groupQuestion).not.toHaveText("What is your name?");
    } finally {
      await db.delete(form).where(eq(form.id, formId));
    }
  });

  test("settles the preview when the field content changes in flight", async ({
    page,
  }) => {
    test.setTimeout(180_000);

    const { formId } = await seedPreviewForm({
      fields: [textField("Your name", "What should we call you?")],
    });

    try {
      await page.route(/\/api\/preview\/conversation$/, async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        await route.continue();
      });

      await page.goto(`/forms/${formId}`);
      await openQuestionsEditor(page);
      const inlineDescription = page
        .locator('textarea[placeholder="Field description"]')
        .first();
      await expect(inlineDescription).toBeVisible({ timeout: 30_000 });

      const firstFieldRow = inlineDescription.locator(
        "xpath=ancestor::div[contains(@class,'relative')][1]",
      );
      await firstFieldRow.getByRole("button").first().click();
      const sheet = page.getByRole("dialog");
      await expect(sheet).toBeVisible({ timeout: 10_000 });

      const sheetDescription = sheet.getByLabel("Field description");
      await sheet.getByRole("button", { name: "Preview question" }).click();
      await expect(
        sheet.getByTestId("field-question-preview-skeleton"),
      ).toBeVisible({ timeout: 5_000 });

      // Clear the description and leave the field while the request is still
      // in flight. The blur gate refuses the empty field, so only the dropped
      // response can settle the box.
      await sheetDescription.fill("");
      await sheetDescription.press("Tab");
      await expect(
        sheet.getByTestId("field-question-preview-skeleton"),
      ).toBeHidden({ timeout: 5_000 });
      await expect(
        sheet.getByRole("button", { name: "Preview question" }),
      ).toBeEnabled();
      await expect(
        sheet.getByText(
          "Add a field name and description to preview the question.",
        ),
      ).toBeVisible();
    } finally {
      await db.delete(form).where(eq(form.id, formId));
    }
  });
});
