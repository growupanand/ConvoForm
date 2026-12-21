import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

const REPO_ROOT = path.resolve(__dirname, "../../..");
const AUTH_FILE = path.join(
  REPO_ROOT,
  "packages/e2e/playwright/.auth/user.json",
);

const DEFAULT_BASE_URL = "http://localhost:3000";

const DEV_MARKERS =
  /(^|[-_.])(dev|development|preview|staging|stage|test|branch)([-_.]|$)/i;
const PRODUCTION_MARKERS = /(^|[-_.])(prod|production|live)([-_.]|$)/i;

function loadEnv() {
  dotenv.config({ path: path.join(REPO_ROOT, ".env") });
}

function getAppUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL ?? DEFAULT_BASE_URL).replace(
    /\/+$/,
    "",
  );
}

function isLocalHost(hostname: string) {
  return (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname === "127.0.0.1" ||
    hostname === "0.0.0.0" ||
    hostname === "::1" ||
    hostname === "[::1]" ||
    hostname === "host.docker.internal"
  );
}

function includesMarker(value: string, marker: RegExp) {
  return marker.test(value);
}

function parseUrl(label: string, value: string) {
  try {
    return new URL(value);
  } catch {
    throw new Error(`Refusing to create a dev session: ${label} is not a URL.`);
  }
}

function assertAllowedEnvironment() {
  const problems: string[] = [];

  if (process.env.NODE_ENV === "production") {
    problems.push("NODE_ENV is production.");
  }

  if (process.env.VERCEL_ENV === "production") {
    problems.push("VERCEL_ENV is production.");
  }

  if (!process.env.BETTER_AUTH_SECRET) {
    problems.push("BETTER_AUTH_SECRET is not set.");
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    problems.push("DATABASE_URL is not set.");
  } else {
    const parsed = parseUrl("DATABASE_URL", databaseUrl);
    const databaseName = decodeURIComponent(
      parsed.pathname.replace(/^\/+/, ""),
    );
    const label = `${parsed.hostname}${databaseName ? `/${databaseName}` : ""}`;

    if (!isLocalHost(parsed.hostname)) {
      if (
        includesMarker(parsed.hostname, PRODUCTION_MARKERS) ||
        includesMarker(databaseName, PRODUCTION_MARKERS)
      ) {
        problems.push(
          `DATABASE_URL points at production (${label}). Point it at a local database or a dev branch.`,
        );
      } else if (
        !includesMarker(parsed.hostname, DEV_MARKERS) &&
        !includesMarker(databaseName, DEV_MARKERS)
      ) {
        problems.push(
          `DATABASE_URL does not look local or like a dev branch (${label}). Refusing to create a session.`,
        );
      }
    }
  }

  const appUrl = parseUrl("NEXT_PUBLIC_APP_URL", getAppUrl());
  const appHost = appUrl.hostname;
  if (!isLocalHost(appHost)) {
    if (includesMarker(appHost, PRODUCTION_MARKERS)) {
      problems.push(
        `The app URL points at production (${appHost}). Use a local server or a dev branch.`,
      );
    } else if (
      !appHost.endsWith(".vercel.app") &&
      !includesMarker(appHost, DEV_MARKERS)
    ) {
      problems.push(
        `The app URL does not look local or like a dev branch (${appHost}). Refusing to create a session.`,
      );
    }
  }

  if (problems.length > 0) {
    throw new Error(
      `Refusing to create a dev session:\n- ${problems.join("\n- ")}`,
    );
  }
}

function parseArgs() {
  const args = process.argv.slice(2);
  const fresh = args.includes("--fresh");

  if (args.includes("--help") || args.includes("-h")) {
    console.log(`Usage: bun run --filter @convoform/e2e dev:login [--fresh]

Signs in the shared e2e test user and writes
packages/e2e/playwright/.auth/user.json.

  --fresh  use a new throwaway user instead of the shared test user`);
    process.exit(0);
  }

  const unknown = args.filter((arg) => arg !== "--fresh" && arg !== "--");
  if (unknown.length > 0) {
    throw new Error(`Unknown argument: ${unknown.join(" ")}`);
  }

  return { fresh };
}

async function main() {
  loadEnv();
  const { fresh } = parseArgs();
  assertAllowedEnvironment();

  const { TEST_EMAIL, TEST_NAME, getTestUserSession } = await import(
    "./utils/auth"
  );

  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const email = fresh ? `e2e_dev_${unique}@example.com` : TEST_EMAIL;
  const name = fresh ? "E2E Dev User" : TEST_NAME;

  const session = await getTestUserSession({ email, name });

  fs.mkdirSync(path.dirname(AUTH_FILE), { recursive: true });
  fs.writeFileSync(
    AUTH_FILE,
    `${JSON.stringify({ cookies: session.cookies, origins: [] }, null, 2)}\n`,
  );

  console.log(`Signed in ${session.email} (${session.id})`);
  console.log(`Storage state written to ${AUTH_FILE}`);
  console.log(
    "Use it with Playwright: the chromium project already loads this file as storageState.",
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
