/**
 * Idempotent auth cutover helper.
 *
 * The better-auth tables are the app's existing User / Organization /
 * OrganizationMember tables (see packages/db/src/schema). The SQL migration
 * renames the legacy Clerk id columns in place, backfills names, emails,
 * verification flags and roles, and adds the new auth tables. That means the
 * user, organization and membership rows are already the auth rows: there is
 * no second copy to import and no id can drift.
 *
 * This script only does the parts SQL cannot express safely:
 * - reports a diff of users / organizations / memberships,
 * - normalizes legacy roles (`org:admin` → `owner`, `org:member` → `member`;
 *   every Clerk membership was an admin and every org needs an owner),
 * - creates the missing personal workspaces for users with no organization,
 * - optionally reconciles the user list against a Clerk JSON export.
 *
 * Usage:
 *   bun run --filter @convoform/db migrate:auth            # dry run (default)
 *   bun run --filter @convoform/db migrate:auth -- --apply # write changes
 *   bun run --filter @convoform/db migrate:auth -- --clerk-export ./clerk-export.json
 *
 * The dry run works against both the legacy schema (before the Drizzle
 * migration) and the migrated schema. `--apply` requires the Drizzle migration
 * to be applied first.
 *
 * Never prints emails, names, ids, hashes or tokens.
 */
import { readFile } from "node:fs/promises";
import { eq } from "drizzle-orm";

import {
  ensurePersonalWorkspace,
  normalizeLegacyRole,
} from "../src/authMigration";
import {
  AuthMigrationError,
  type AuthMigrationExportUser,
  type AuthMigrationMembership,
  type AuthMigrationReport,
  type AuthMigrationSnapshot,
  analyzeAuthMigration,
  assertNoCredentialSecrets,
  assertReportIsSafeToApply,
  extractExportUsers,
} from "../src/authMigrationReport";
import { db } from "../src/db";
import { organization, organizationMember, user } from "../src/schema";

type Options = {
  apply: boolean;
  clerkExport?: string;
};

const REQUIRED_AUTH_COLUMNS: Record<string, string[]> = {
  User: [
    "id",
    "name",
    "email",
    "emailVerified",
    "image",
    "createdAt",
    "updatedAt",
  ],
  Organization: [
    "id",
    "name",
    "slug",
    "logo",
    "metadata",
    "isPersonal",
    "createdAt",
    "updatedAt",
  ],
  OrganizationMember: [
    "id",
    "role",
    "userId",
    "organizationId",
    "createdAt",
    "updatedAt",
  ],
  Session: [
    "id",
    "expiresAt",
    "token",
    "userId",
    "activeOrganizationId",
    "createdAt",
    "updatedAt",
  ],
  Account: ["id", "accountId", "providerId", "userId"],
  Verification: ["id", "identifier", "value", "expiresAt"],
  Invitation: [
    "id",
    "organizationId",
    "email",
    "role",
    "status",
    "expiresAt",
    "inviterId",
  ],
  RateLimit: ["id", "key", "count", "lastRequest"],
};

type SchemaMode = "migrated" | "legacy";

async function detectAuthSchemaMode(): Promise<SchemaMode> {
  const tableNames = Object.keys(REQUIRED_AUTH_COLUMNS);
  const { rows } = await db.$client.query<{
    table_name: string;
    column_name: string;
  }>(
    `SELECT table_name, column_name
       FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = ANY($1::text[])`,
    [tableNames],
  );

  const present = new Set(
    rows.map((row) => `${row.table_name}.${row.column_name}`),
  );
  const missing = tableNames.flatMap((tableName) =>
    (REQUIRED_AUTH_COLUMNS[tableName] ?? [])
      .filter((column) => !present.has(`${tableName}.${column}`))
      .map((column) => `${tableName}.${column}`),
  );

  if (missing.length === 0) {
    return "migrated";
  }

  const legacyColumns = [
    "User.userId",
    "Organization.organizationId",
    "OrganizationMember.memberId",
  ];
  if (legacyColumns.every((column) => present.has(column))) {
    return "legacy";
  }

  const preview = missing.slice(0, 12).join(", ");
  const remainder =
    missing.length > 12 ? `, and ${missing.length - 12} more` : "";

  throw new AuthMigrationError(
    `The auth schema is neither the legacy shape nor the migrated shape. Missing: ${preview}${remainder}. Restore a backup or inspect the schema before running this script.`,
  );
}

function parseArgs(argv: string[]): Options {
  const options: Options = { apply: false };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--apply" || argument === "--no-dry-run") {
      options.apply = true;
      continue;
    }

    if (argument === "--clerk-export") {
      const value = argv[index + 1];
      if (!value) {
        throw new AuthMigrationError(
          "--clerk-export requires a path to the JSON export.",
        );
      }
      options.clerkExport = value;
      index += 1;
    }
  }

  return options;
}

async function loadSnapshot(mode: SchemaMode) {
  if (mode === "legacy") {
    return loadLegacySnapshot();
  }

  return loadMigratedSnapshot();
}

async function loadMigratedSnapshot() {
  const [users, organizations, memberships] = await Promise.all([
    db
      .select({
        id: user.id,
        email: user.email,
        name: user.name,
        emailVerified: user.emailVerified,
        createdAt: user.createdAt,
      })
      .from(user),
    db
      .select({
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        isPersonal: organization.isPersonal,
        createdAt: organization.createdAt,
      })
      .from(organization),
    db
      .select({
        id: organizationMember.id,
        userId: organizationMember.userId,
        organizationId: organizationMember.organizationId,
        role: organizationMember.role,
        createdAt: organizationMember.createdAt,
      })
      .from(organizationMember),
  ]);

  return { users, organizations, memberships };
}

async function loadLegacySnapshot() {
  const [usersResult, organizationsResult, membershipsResult] =
    await Promise.all([
      db.$client.query<{
        id: string;
        email: string;
        firstName: string | null;
        lastName: string | null;
        createdAt: Date;
      }>(
        `SELECT "userId" AS id, email, "firstName", "lastName", "createdAt" FROM "User"`,
      ),
      db.$client.query<{
        id: string;
        name: string;
        slug: string | null;
        createdAt: Date;
      }>(
        `SELECT "organizationId" AS id, name, slug, "createdAt" FROM "Organization"`,
      ),
      db.$client.query<{
        id: string;
        userId: string;
        organizationId: string;
        role: string;
        createdAt: Date;
      }>(
        `SELECT "memberId" AS id, "userId", "organizationId", role, "createdAt" FROM "OrganizationMember"`,
      ),
    ]);

  const users = usersResult.rows.map((row) => ({
    id: row.id,
    email: row.email,
    name:
      [row.firstName, row.lastName].filter(Boolean).join(" ").trim() ||
      row.email.split("@")[0] ||
      "User",
    emailVerified: true,
    createdAt: new Date(row.createdAt),
  }));
  const organizations = organizationsResult.rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug ?? "",
    isPersonal: false,
    createdAt: new Date(row.createdAt),
  }));
  const memberships = membershipsResult.rows.map((row) => ({
    id: row.id,
    userId: row.userId,
    organizationId: row.organizationId,
    role: row.role,
    createdAt: new Date(row.createdAt),
  }));

  return { users, organizations, memberships };
}

async function loadExportUsers(
  path: string | undefined,
): Promise<AuthMigrationExportUser[] | undefined> {
  if (!path) {
    return undefined;
  }

  const raw = await readFile(path, "utf8");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new AuthMigrationError("The Clerk export is not valid JSON.");
  }
  const users = extractExportUsers(parsed);

  if (users.length === 0) {
    throw new AuthMigrationError(
      "Could not find a user list in the Clerk export. Expected an array or a users/data/results/records field.",
    );
  }

  assertNoCredentialSecrets(users);
  return users;
}

async function applyRoleMigration(
  memberships: AuthMigrationMembership[],
): Promise<number> {
  let updated = 0;

  for (const membership of memberships) {
    const normalizedRole = normalizeLegacyRole(membership.role);
    if (normalizedRole === null || normalizedRole === membership.role) {
      continue;
    }

    await db
      .update(organizationMember)
      .set({ role: normalizedRole, updatedAt: new Date() })
      .where(eq(organizationMember.id, membership.id));
    updated += 1;
  }

  return updated;
}

async function ensureOwners(snapshot: AuthMigrationSnapshot): Promise<number> {
  const userIds = new Set(snapshot.users.map((userRow) => userRow.id));
  const organizationIds = new Set(
    snapshot.organizations.map((organizationRow) => organizationRow.id),
  );
  const owners = new Set(
    snapshot.memberships
      .filter(
        (membership) =>
          userIds.has(membership.userId) &&
          organizationIds.has(membership.organizationId) &&
          normalizeLegacyRole(membership.role) === "owner",
      )
      .map((membership) => membership.organizationId),
  );

  let promoted = 0;
  for (const organizationRow of snapshot.organizations) {
    if (owners.has(organizationRow.id)) {
      continue;
    }

    const oldestMembership = snapshot.memberships
      .filter(
        (membership) =>
          membership.organizationId === organizationRow.id &&
          userIds.has(membership.userId) &&
          organizationIds.has(membership.organizationId),
      )
      .sort(
        (left, right) => left.createdAt.getTime() - right.createdAt.getTime(),
      )[0];

    if (!oldestMembership) {
      continue;
    }

    await db
      .update(organizationMember)
      .set({ role: "owner", updatedAt: new Date() })
      .where(eq(organizationMember.id, oldestMembership.id));
    promoted += 1;
  }

  return promoted;
}

async function createPersonalWorkspaces(): Promise<number> {
  const [allUsers, memberships] = await Promise.all([
    db.select({ id: user.id, name: user.name }).from(user),
    db.select({ userId: organizationMember.userId }).from(organizationMember),
  ]);
  const usersWithOrganization = new Set(
    memberships.map((membership) => membership.userId),
  );

  let created = 0;

  for (const userRow of allUsers) {
    if (usersWithOrganization.has(userRow.id)) {
      continue;
    }

    await ensurePersonalWorkspace({
      userId: userRow.id,
      userName: userRow.name,
    });
    created += 1;
  }

  return created;
}

function printReport(
  report: AuthMigrationReport,
  options: Options,
  applied: {
    rolesUpdated: number;
    ownersPromoted: number;
    personalWorkspacesCreated: number;
  },
  mode: SchemaMode,
) {
  console.log("");
  console.log(
    options.apply ? "Auth migration (apply)" : "Auth migration (dry run)",
  );
  if (mode === "legacy") {
    console.log(
      "  reading the legacy schema (pre-migration); apply the Drizzle migration before --apply",
    );
  }
  console.log(`  users: ${report.counts.users}`);
  console.log(`  organizations: ${report.counts.organizations}`);
  console.log(`  memberships: ${report.counts.memberships}`);
  console.log("");
  console.log("Diff");
  console.log(
    `  users without an organization: ${report.issues.usersWithoutOrganization}`,
  );
  console.log(
    `  multi-organization users: ${report.issues.multiOrganizationUsers}`,
  );
  console.log(`  duplicate email groups: ${report.issues.duplicateEmails}`);
  console.log(`  duplicate email rows: ${report.issues.duplicateEmailRows}`);
  console.log("  auto-repaired by the schema migration:");
  console.log(
    `    duplicate organization ids: ${report.issues.duplicateOrganizationIds} (${report.issues.duplicateOrganizationIdRows} rows)`,
  );
  console.log(
    `    duplicate memberships: ${report.issues.duplicateMemberships} (${report.issues.duplicateMembershipRows} rows)`,
  );
  console.log(
    `    duplicate normalized slugs: ${report.issues.duplicateOrganizationSlugs} (${report.issues.duplicateOrganizationSlugRows} rows)`,
  );
  console.log(`  orphan memberships: ${report.issues.orphanMemberships}`);
  console.log(
    `    missing user: ${report.issues.orphanMembershipsMissingUser}`,
  );
  console.log(
    `    missing organization: ${report.issues.orphanMembershipsMissingOrganization}`,
  );
  console.log(
    `  organizations without an owner: ${report.issues.organizationsWithoutOwner}`,
  );
  console.log(
    `    without any members: ${report.issues.organizationsWithoutMembers}`,
  );
  console.log(
    `    with members but no owner: ${report.issues.organizationsWithMembersButNoOwner}`,
  );
  console.log(
    `  memberships with an unknown role: ${report.issues.membershipsWithUnknownRole}`,
  );
  console.log(
    `  users with an unverified email: ${report.issues.unverifiedUsers}`,
  );

  if (report.exportComparison) {
    console.log("");
    console.log("Clerk export");
    console.log(`  users in export: ${report.exportComparison.exportUsers}`);
    console.log(`  users in auth: ${report.exportComparison.authUsers}`);
    console.log(
      `  missing from auth: ${report.exportComparison.missingFromAuth}`,
    );
    console.log(
      `  missing from export: ${report.exportComparison.missingFromExport}`,
    );
  }

  if (options.apply) {
    console.log("");
    console.log("Applied");
    console.log(`  roles normalized: ${applied.rolesUpdated}`);
    console.log(`  owners promoted: ${applied.ownersPromoted}`);
    console.log(
      `  personal workspaces created: ${applied.personalWorkspacesCreated}`,
    );
  } else {
    console.log("");
    console.log(
      `Dry run: no changes written. ${report.issues.personalWorkspacesToCreate} personal workspace(s) would be created. Re-run with --apply after reviewing this report.`,
    );
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const mode = await detectAuthSchemaMode();

  if (mode === "legacy" && options.apply) {
    throw new AuthMigrationError(
      "The Drizzle migration has not been applied. Back up the database, run bun run drizzle:apply-migration, then run this script with --apply.",
    );
  }

  const exportUsers = await loadExportUsers(options.clerkExport);
  const snapshot = await loadSnapshot(mode);
  const report = analyzeAuthMigration(snapshot, exportUsers);

  if (!options.apply) {
    printReport(
      report,
      options,
      {
        rolesUpdated: 0,
        ownersPromoted: 0,
        personalWorkspacesCreated: 0,
      },
      mode,
    );

    if (
      report.issues.duplicateEmails > 0 ||
      report.issues.membershipsWithUnknownRole > 0
    ) {
      console.log(
        "Blocking issues found. Resolve them before running with --apply.",
      );
    } else if (
      report.issues.orphanMemberships > 0 ||
      report.issues.organizationsWithoutMembers > 0
    ) {
      console.log(
        "Warnings found. Orphan memberships and empty organizations are reported but do not block the auth migration.",
      );
    }
    return;
  }

  assertReportIsSafeToApply(report);

  const rolesUpdated = await applyRoleMigration(snapshot.memberships);
  const ownersPromoted = await ensureOwners(snapshot);
  const personalWorkspacesCreated = await createPersonalWorkspaces();

  const finalSnapshot = await loadSnapshot("migrated");
  const finalReport = analyzeAuthMigration(finalSnapshot, exportUsers);
  printReport(
    finalReport,
    options,
    {
      rolesUpdated,
      ownersPromoted,
      personalWorkspacesCreated,
    },
    "migrated",
  );

  if (
    finalReport.issues.usersWithoutOrganization > 0 ||
    finalReport.issues.organizationsWithMembersButNoOwner > 0 ||
    finalReport.issues.membershipsWithUnknownRole > 0
  ) {
    process.exitCode = 1;
    console.error(
      "\nThe auth data still has unresolved issues. Do not deploy until they are fixed.",
    );
  }
}

void main()
  .catch((error) => {
    if (error instanceof AuthMigrationError) {
      console.error(error.message);
    } else {
      // Database errors can echo row values in their messages. Keep the log
      // free of emails, names and ids.
      const code =
        error && typeof error === "object" && "code" in error
          ? String(error.code)
          : undefined;
      console.error(
        `Auth migration failed (${
          error instanceof Error ? error.name : "UnknownError"
        }${code ? ` ${code}` : ""}). Check the database connection and schema, then run the dry run again.`,
      );
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$client.end();
  });
