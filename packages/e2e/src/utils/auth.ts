import { testAuth } from "@convoform/api/src/auth.test-utils";
import { and, db, desc, eq, like, ne, sql } from "@convoform/db";
import { ensurePersonalWorkspace } from "@convoform/db/src/authMigration";
import {
  invitation,
  organizationMember,
  user,
  verification,
} from "@convoform/db/src/schema";
import type { BrowserContext, Page } from "@playwright/test";

const DEFAULT_BASE_URL = "http://localhost:3000";

export const TEST_EMAIL = "e2e_test_user_v1@example.com";
export const TEST_NAME = "E2E Test User";

export function getBaseUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL ?? DEFAULT_BASE_URL).replace(
    /\/+$/,
    "",
  );
}

type TestUser = {
  id: string;
  email: string;
  name: string;
};

type TestSignInOptions = {
  email?: string;
  name?: string;
};

async function findUserByEmail(email: string): Promise<TestUser | null> {
  const [found] = await db
    .select({ id: user.id, email: user.email, name: user.name })
    .from(user)
    .where(eq(user.email, email))
    .limit(1);

  return found ?? null;
}

async function findOrCreateTestUser({
  email,
  name,
}: {
  email: string;
  name: string;
}): Promise<TestUser> {
  const existing = await findUserByEmail(email);
  if (existing) {
    return existing;
  }

  const test = (await testAuth.$context).test;
  const saved = await test.saveUser(test.createUser({ email, name }));

  return { id: saved.id, email: saved.email, name: saved.name };
}

/**
 * Creates (or reuses) the test user and a personal organization, then creates
 * a Better Auth session for them. Returns the session cookies without touching
 * a browser context.
 */
export async function getTestUserSession({
  email = TEST_EMAIL,
  name = TEST_NAME,
}: TestSignInOptions = {}) {
  const testUser = await findOrCreateTestUser({ email, name });
  const organizationId = await ensurePersonalWorkspace({
    userId: testUser.id,
    userName: testUser.name,
  });

  const test = (await testAuth.$context).test;
  const cookies = await test.getCookies({
    userId: testUser.id,
    domain: new URL(getBaseUrl()).hostname,
    session: { activeOrganizationId: organizationId },
  });

  return { ...testUser, organizationId, cookies };
}

/**
 * Signs a Playwright context in as the shared test user without sending a
 * magic link. Creates the user and a personal organization on first use.
 *
 * Only works against the local app and a development database. The
 * `dev:login` script enforces that before calling this helper.
 */
export async function signInWithTestUtils(
  context: BrowserContext,
  options: TestSignInOptions = {},
) {
  const session = await getTestUserSession(options);
  await context.addCookies(session.cookies);
  return session;
}

/** Signs a context in as a new plain member of an existing organization. */
export async function signInAsNewMember(
  context: BrowserContext,
  { email, organizationId }: { email: string; organizationId: string },
) {
  const { id: userId } = await findOrCreateTestUser({
    email,
    name: "E2E Member",
  });
  const test = (await testAuth.$context).test;
  if (!test.addMember) {
    throw new Error("The Better Auth organization plugin is not loaded.");
  }

  await test.addMember({ userId, organizationId, role: "member" });
  await context.addCookies(
    await test.getCookies({
      userId,
      domain: new URL(getBaseUrl()).hostname,
      session: { activeOrganizationId: organizationId },
    }),
  );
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
  const [pending] = await db
    .select({ identifier: verification.identifier })
    .from(verification)
    .where(
      and(
        like(verification.identifier, "magic-link:%"),
        sql`${verification.value}::jsonb->>'email' = ${email}`,
        sql`${verification.expiresAt} > now()`,
      ),
    )
    .orderBy(desc(verification.createdAt))
    .limit(1);

  const identifier = pending?.identifier;
  if (!identifier) {
    throw new Error("No pending magic-link token found for the test user.");
  }

  return identifier.slice("magic-link:".length);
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

  const test = (await testAuth.$context).test;
  await test.saveUser(
    test.createUser({ id, email, name, emailVerified: true }),
  );

  return { id, email, name };
}

export async function deleteInvitationsForEmail(email: string) {
  await db
    .delete(invitation)
    .where(sql`lower(${invitation.email}) = lower(${email})`);
}

export async function deleteOnboardingTestUser(email: string) {
  await deleteTestUser(email);
}

export async function deleteTestUser(email: string) {
  const existing = await findUserByEmail(email);
  if (!existing) {
    return;
  }

  const test = (await testAuth.$context).test;
  if (!test.deleteOrganization) {
    throw new Error("The Better Auth organization plugin is not loaded.");
  }

  const memberships = await db
    .select({ organizationId: organizationMember.organizationId })
    .from(organizationMember)
    .where(eq(organizationMember.userId, existing.id));

  for (const { organizationId } of memberships) {
    const [otherMember] = await db
      .select({ id: organizationMember.id })
      .from(organizationMember)
      .where(
        and(
          eq(organizationMember.organizationId, organizationId),
          ne(organizationMember.userId, existing.id),
        ),
      )
      .limit(1);

    if (!otherMember) {
      await test.deleteOrganization(organizationId);
    }
  }

  await db
    .delete(organizationMember)
    .where(eq(organizationMember.userId, existing.id));
  await test.deleteUser(existing.id);
}

export async function signOut(page: Page) {
  const baseURL = getBaseUrl();
  await page.request.post(`${baseURL}/api/auth/sign-out`, {
    headers: { origin: baseURL },
  });
}
