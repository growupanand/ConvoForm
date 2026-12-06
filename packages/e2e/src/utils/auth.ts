import type { Page } from "@playwright/test";
import { Client } from "pg";

const DEFAULT_BASE_URL = "http://localhost:3000";

export const TEST_EMAIL = "e2e_test_user_v1@example.com";
export const TEST_NAME = "E2E Test User";

export function getBaseUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL ?? DEFAULT_BASE_URL).replace(
    /\/+$/,
    "",
  );
}

async function withDb<T>(run: (client: Client) => Promise<T>): Promise<T> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set; e2e auth helpers need it.");
  }

  const client = new Client({ connectionString });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

async function requestMagicLink(
  page: Page,
  {
    email,
    name,
    callbackURL = "/dashboard",
    newUserCallbackURL = "/forms",
  }: {
    email: string;
    name?: string;
    callbackURL?: string;
    newUserCallbackURL?: string;
  },
) {
  const baseURL = getBaseUrl();
  const response = await page.request.post(
    `${baseURL}/api/auth/sign-in/magic-link`,
    {
      data: { email, name, callbackURL, newUserCallbackURL },
      headers: { origin: baseURL },
    },
  );

  if (!response.ok()) {
    throw new Error(
      `Magic-link request failed (${response.status()}): ${await response.text()}`,
    );
  }
}

async function readMagicLinkToken(email: string): Promise<string> {
  return withDb(async (client) => {
    const result = await client.query<{ identifier: string }>(
      `SELECT "identifier"
         FROM "Verification"
        WHERE "identifier" LIKE 'magic-link:%'
          AND "value"::jsonb->>'email' = $1
          AND "expiresAt" > now()
        ORDER BY "createdAt" DESC
        LIMIT 1`,
      [email],
    );

    const identifier = result.rows[0]?.identifier;
    if (!identifier) {
      throw new Error("No pending magic-link token found for the test user.");
    }

    return identifier.slice("magic-link:".length);
  });
}

export async function signInWithMagicLink(
  page: Page,
  {
    email,
    name,
    callbackURL = "/dashboard",
    newUserCallbackURL = "/forms",
  }: {
    email: string;
    name?: string;
    callbackURL?: string;
    newUserCallbackURL?: string;
  },
) {
  await requestMagicLink(page, {
    email,
    name,
    callbackURL,
    newUserCallbackURL,
  });
  const token = await readMagicLinkToken(email);
  const baseURL = getBaseUrl();
  const verifyUrl = new URL(`${baseURL}/api/auth/magic-link/verify`);
  verifyUrl.searchParams.set("token", token);
  verifyUrl.searchParams.set("callbackURL", callbackURL);
  verifyUrl.searchParams.set("newUserCallbackURL", newUserCallbackURL);

  await page.goto(verifyUrl.toString());
  await page.waitForURL(
    (url) => url.pathname !== "/api/auth/magic-link/verify",
    { timeout: 30_000 },
  );
}

export async function getOrCreateTestUser() {
  return { email: TEST_EMAIL, name: TEST_NAME };
}

export async function createOnboardingTestUser() {
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const email = `e2e_onboarding_${unique}@example.com`;
  return { email, name: "Ava Stone" };
}

export async function createImportedTestUser() {
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const email = `e2e_imported_${unique}@example.com`;
  const id = `user_e2e_imported_${unique}`;
  const name = "Imported User";

  await withDb(async (client) => {
    await client.query(
      `INSERT INTO "User" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, true, now(), now())`,
      [id, name, email],
    );
  });

  return { id, email, name };
}

export async function deleteInvitationsForEmail(email: string) {
  await withDb(async (client) => {
    await client.query(
      `DELETE FROM "Invitation" WHERE lower("email") = lower($1)`,
      [email],
    );
  });
}

export async function deleteOnboardingTestUser(email: string) {
  await deleteTestUser(email);
}

export async function deleteTestUser(email: string) {
  await withDb(async (client) => {
    await client.query("BEGIN");
    try {
      await client.query(
        `CREATE TEMP TABLE delete_orgs ON COMMIT DROP AS
         SELECT m."organizationId"
           FROM "OrganizationMember" m
          WHERE m."userId" IN (SELECT "id" FROM "User" WHERE "email" = $1)
            AND (SELECT count(*) FROM "OrganizationMember" other
                  WHERE other."organizationId" = m."organizationId") = 1`,
        [email],
      );
      await client.query(
        `DELETE FROM "OrganizationMember"
          WHERE "userId" IN (SELECT "id" FROM "User" WHERE "email" = $1)
             OR "organizationId" IN (SELECT "organizationId" FROM delete_orgs)`,
        [email],
      );
      await client.query(
        `DELETE FROM "Organization"
          WHERE "id" IN (SELECT "organizationId" FROM delete_orgs)`,
      );
      await client.query(`DELETE FROM "User" WHERE "email" = $1`, [email]);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  });
}

export async function signOut(page: Page) {
  const baseURL = getBaseUrl();
  await page.request.post(`${baseURL}/api/auth/sign-out`, {
    headers: { origin: baseURL },
  });
}
