import path from "node:path";
import { test as setup } from "@playwright/test";
import { signInWithTestUtils } from "../utils/auth";

// Setup must be run serially, this is necessary if Playwright is configured
// to run fully parallel: https://playwright.dev/docs/test-parallel
setup.describe.configure({ mode: "serial" });

// Define the path to the storage file
const authFile = path.join(__dirname, "../../playwright/.auth/user.json");

setup("authenticate and save state to storage", async ({ page }) => {
  await setup.step("create a test session", async () => {
    const session = await signInWithTestUtils(page.context());
    console.log(`Authenticated test user: ${session.email}`);
  });

  // Navigate to a protected page to verify auth worked
  await page.goto("/dashboard");
  await page.waitForURL("**/dashboard**", { timeout: 30000 });

  // Save storage state for reuse in other tests
  await page.context().storageState({ path: authFile });
});
