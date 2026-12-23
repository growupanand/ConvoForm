import { expect, test } from "@playwright/test";

/**
 * Multi-language forms are additive and opt-in. This smoke test covers the
 * owner flow (enable Hindi, see the draft preview) and the respondent link
 * (`?lang=hi` preselects Hindi on the viewer wrapper).
 */
test.describe("Multi-language forms", () => {
  test("enables Hindi and opens the form with ?lang=hi", async ({ page }) => {
    await page.goto("/forms");

    await expect(page.getByRole("heading", { name: "Forms" })).toBeVisible({
      timeout: 15000,
    });

    await page
      .getByRole("button", { name: "New Form", exact: true })
      .first()
      .click();
    await page.getByRole("menuitem", { name: "Blank form" }).click();

    await page.waitForURL(/\/forms\/[^/?#]+/, { timeout: 30000 });
    const formId = new URL(page.url()).pathname.split("/")[2];
    expect(formId).toBeTruthy();

    await page.goto(`/forms/${formId}/settings`);
    const publishSwitch = page.locator("#isFormPublished");
    await expect(publishSwitch).toBeVisible({ timeout: 30000 });
    if (!(await publishSwitch.isChecked())) {
      const publishResponse = page.waitForResponse(
        (response) =>
          response.url().includes("form.updateIsPublished") && response.ok(),
        { timeout: 30000 },
      );
      await publishSwitch.click();
      await publishResponse;
      await expect(publishSwitch).toBeChecked({ timeout: 15000 });
    }

    await page.goto(`/forms/${formId}/settings/languages`);
    await expect(page.getByRole("heading", { name: "Languages" })).toBeVisible({
      timeout: 30000,
    });

    const hindiSwitch = page.locator("#language-hi");
    await expect(hindiSwitch).toBeVisible({ timeout: 30000 });
    if (!(await hindiSwitch.isChecked())) {
      await hindiSwitch.click();
    }
    await expect(hindiSwitch).toBeChecked({ timeout: 15000 });
    // Wait for the settings mutation + refetch before publishing.
    await expect(
      page.getByRole("button", { name: "Translate missing" }),
    ).toBeVisible({ timeout: 30000 });

    // Enabling a language opens its translations editor.
    await expect(page.getByText("Welcome screen")).toBeVisible({
      timeout: 30000,
    });

    // Edit one translated string and wait for autosave.
    const translationBox = page.locator('[id^="translation-"]').first();
    const saveRequest = page.waitForResponse(
      (response) =>
        response.url().includes("form.updateTranslations") && response.ok(),
    );
    await translationBox.fill("स्वागत है");
    await translationBox.blur();
    await saveRequest;
    await expect(translationBox).toHaveValue("स्वागत है");

    // Language settings are versioned: publish before the respondent link sees
    // Hindi.
    await page.goto(`/forms/${formId}`);
    const publishButton = page.getByRole("button", {
      name: "Publish changes",
      exact: true,
    });
    await expect(publishButton).toBeEnabled({ timeout: 30000 });
    await publishButton.click();
    await expect(page.getByText("Published successfully")).toBeVisible({
      timeout: 30000,
    });
    await expect(
      page.getByRole("button", { name: "Published", exact: true }),
    ).toBeDisabled({ timeout: 30000 });

    await page.goto(`/view/${formId}?lang=hi`);
    await expect(page.locator('div[lang="hi"]').first()).toBeVisible({
      timeout: 30000,
    });
    await expect(page.getByRole("group", { name: "फ़ॉर्म की भाषा" })).toBeVisible(
      { timeout: 30000 },
    );
    await expect(page.getByRole("heading", { name: "स्वागत है" })).toBeVisible({
      timeout: 30000,
    });

    // Start the form. The language is fixed for the conversation, so the
    // switcher must disappear.
    await page.getByRole("button", { name: "Start" }).click();
    await expect(page.getByRole("button", { name: "फिर से शुरू करें" })).toBeVisible(
      { timeout: 30000 },
    );
    const answerInput = page.locator("textarea").first();
    await expect(answerInput).toBeVisible({ timeout: 30000 });
    await expect(page.locator('button[lang="en"]')).toHaveCount(0);

    // Switching on the welcome screen must be sent with the new conversation,
    // not the language captured on the first render.
    await page.goto(`/view/${formId}`);
    await expect(page.locator('button[lang="en"]')).toHaveAttribute(
      "aria-pressed",
      "true",
      { timeout: 30000 },
    );
    await page.locator('button[lang="hi"]').click();
    await expect(page.locator('button[lang="hi"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    const newConversationRequest = page.waitForRequest(
      (request) =>
        request.url().includes("/api/conversation") &&
        request.method() === "POST",
    );
    await page.getByRole("button", { name: "Start" }).click();
    const newConversationBody = JSON.parse(
      (await newConversationRequest).postData() ?? "{}",
    );
    expect(newConversationBody.type).toBe("new");
    expect(newConversationBody.language).toBe("hi");
  });
});
