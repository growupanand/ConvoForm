import { normalizeLegacyRole } from "./authMigrationIdentity";

export type AuthMigrationUser = {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
  createdAt: Date;
};

export type AuthMigrationOrganization = {
  id: string;
  name: string;
  slug: string;
  isPersonal: boolean;
  createdAt: Date;
};

export type AuthMigrationMembership = {
  id: string;
  userId: string;
  organizationId: string;
  role: string;
  createdAt: Date;
};

export type AuthMigrationSnapshot = {
  users: AuthMigrationUser[];
  organizations: AuthMigrationOrganization[];
  memberships: AuthMigrationMembership[];
};

export type AuthMigrationIssues = {
  duplicateEmails: number;
  duplicateEmailRows: number;
  duplicateOrganizationIds: number;
  duplicateOrganizationIdRows: number;
  duplicateMemberships: number;
  duplicateMembershipRows: number;
  duplicateOrganizationSlugs: number;
  duplicateOrganizationSlugRows: number;
  orphanMemberships: number;
  orphanMembershipsMissingUser: number;
  orphanMembershipsMissingOrganization: number;
  organizationsWithoutOwner: number;
  organizationsWithoutMembers: number;
  organizationsWithMembersButNoOwner: number;
  membershipsWithUnknownRole: number;
  unverifiedUsers: number;
  usersWithoutOrganization: number;
  multiOrganizationUsers: number;
  personalWorkspacesToCreate: number;
};

export type AuthMigrationReport = {
  counts: {
    users: number;
    organizations: number;
    memberships: number;
  };
  issues: AuthMigrationIssues;
  exportComparison?: {
    exportUsers: number;
    authUsers: number;
    missingFromAuth: number;
    missingFromExport: number;
  };
};

export type AuthMigrationExportUser = Record<string, unknown>;

const CREDENTIAL_FIELDS = [
  "password_digest",
  "passwordDigest",
  "totp_secret",
  "totpSecret",
  "two_factor_secret",
  "twoFactorSecret",
] as const;

export class AuthMigrationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthMigrationError";
  }
}

export function extractExportUsers(input: unknown): AuthMigrationExportUser[] {
  if (Array.isArray(input)) {
    return input.filter(isRecord);
  }

  if (!isRecord(input)) {
    return [];
  }

  for (const key of ["users", "data", "results", "records"]) {
    const value = input[key];
    if (Array.isArray(value)) {
      return value.filter(isRecord);
    }
  }

  return [];
}

export function assertNoCredentialSecrets(
  exportUsers: AuthMigrationExportUser[],
): void {
  const withSecrets = exportUsers.filter((exportUser) =>
    hasCredentialField(exportUser),
  ).length;

  if (withSecrets > 0) {
    throw new AuthMigrationError(
      `The export contains credential or TOTP data for ${withSecrets} user(s). Stop and report this instead of guessing how to migrate it.`,
    );
  }
}

function hasCredentialField(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some(hasCredentialField);
  }

  if (!isRecord(value)) {
    return false;
  }

  for (const [key, nestedValue] of Object.entries(value)) {
    if (
      CREDENTIAL_FIELDS.includes(key as (typeof CREDENTIAL_FIELDS)[number]) &&
      typeof nestedValue === "string" &&
      nestedValue.length > 0
    ) {
      return true;
    }

    if (hasCredentialField(nestedValue)) {
      return true;
    }
  }

  return false;
}

export function analyzeAuthMigration(
  snapshot: AuthMigrationSnapshot,
  exportUsers?: AuthMigrationExportUser[],
): AuthMigrationReport {
  const userIds = new Set(snapshot.users.map((user) => user.id));
  const organizationIds = new Set(
    snapshot.organizations.map((organization) => organization.id),
  );

  const emailCounts = new Map<string, number>();
  for (const user of snapshot.users) {
    const email = user.email.trim().toLowerCase();
    emailCounts.set(email, (emailCounts.get(email) ?? 0) + 1);
  }

  const duplicateEmails = [...emailCounts.values()].filter(
    (count) => count > 1,
  ).length;
  const duplicateEmailRows = [...emailCounts.values()]
    .filter((count) => count > 1)
    .reduce((total, count) => total + count, 0);

  const organizationIdCounts = new Map<string, number>();
  for (const organization of snapshot.organizations) {
    organizationIdCounts.set(
      organization.id,
      (organizationIdCounts.get(organization.id) ?? 0) + 1,
    );
  }
  const duplicateOrganizationIds = [...organizationIdCounts.values()].filter(
    (count) => count > 1,
  ).length;
  const duplicateOrganizationIdRows = [...organizationIdCounts.values()]
    .filter((count) => count > 1)
    .reduce((total, count) => total + count, 0);

  const membershipKeyCounts = new Map<string, number>();
  for (const membership of snapshot.memberships) {
    const key = `${membership.userId}\u0000${membership.organizationId}`;
    membershipKeyCounts.set(key, (membershipKeyCounts.get(key) ?? 0) + 1);
  }
  const duplicateMemberships = [...membershipKeyCounts.values()].filter(
    (count) => count > 1,
  ).length;
  const duplicateMembershipRows = [...membershipKeyCounts.values()]
    .filter((count) => count > 1)
    .reduce((total, count) => total + count, 0);

  const slugCounts = new Map<string, number>();
  for (const organization of snapshot.organizations) {
    const slug = normalizeSlug(organization.slug);
    if (slug) {
      slugCounts.set(slug, (slugCounts.get(slug) ?? 0) + 1);
    }
  }
  const duplicateOrganizationSlugs = [...slugCounts.values()].filter(
    (count) => count > 1,
  ).length;
  const duplicateOrganizationSlugRows = [...slugCounts.values()]
    .filter((count) => count > 1)
    .reduce((total, count) => total + count, 0);

  const membershipsByUser = new Map<string, number>();
  const membershipsByOrganization = new Map<string, number>();
  const ownersByOrganization = new Set<string>();
  let orphanMemberships = 0;
  let orphanMembershipsMissingUser = 0;
  let orphanMembershipsMissingOrganization = 0;
  let membershipsWithUnknownRole = 0;

  for (const membership of snapshot.memberships) {
    if (
      !userIds.has(membership.userId) ||
      !organizationIds.has(membership.organizationId)
    ) {
      orphanMemberships += 1;
      if (!userIds.has(membership.userId)) {
        orphanMembershipsMissingUser += 1;
      }
      if (!organizationIds.has(membership.organizationId)) {
        orphanMembershipsMissingOrganization += 1;
      }
      continue;
    }

    membershipsByOrganization.set(
      membership.organizationId,
      (membershipsByOrganization.get(membership.organizationId) ?? 0) + 1,
    );
    membershipsByUser.set(
      membership.userId,
      (membershipsByUser.get(membership.userId) ?? 0) + 1,
    );

    const role = normalizeLegacyRole(membership.role);
    if (role === null) {
      membershipsWithUnknownRole += 1;
    } else if (role === "owner") {
      ownersByOrganization.add(membership.organizationId);
    }
  }

  const usersWithoutOrganization = snapshot.users.filter(
    (user) => !membershipsByUser.has(user.id),
  ).length;
  const multiOrganizationUsers = [...membershipsByUser.values()].filter(
    (count) => count > 1,
  ).length;
  const unverifiedUsers = snapshot.users.filter(
    (user) => !user.emailVerified,
  ).length;
  const organizationsWithoutMembers = snapshot.organizations.filter(
    (organization) => !membershipsByOrganization.has(organization.id),
  ).length;
  const organizationsWithoutOwner = snapshot.organizations.filter(
    (organization) => !ownersByOrganization.has(organization.id),
  ).length;
  const organizationsWithMembersButNoOwner = snapshot.organizations.filter(
    (organization) =>
      membershipsByOrganization.has(organization.id) &&
      !ownersByOrganization.has(organization.id),
  ).length;

  const report: AuthMigrationReport = {
    counts: {
      users: snapshot.users.length,
      organizations: snapshot.organizations.length,
      memberships: snapshot.memberships.length,
    },
    issues: {
      duplicateEmails,
      duplicateEmailRows,
      duplicateOrganizationIds,
      duplicateOrganizationIdRows,
      duplicateMemberships,
      duplicateMembershipRows,
      duplicateOrganizationSlugs,
      duplicateOrganizationSlugRows,
      orphanMemberships,
      orphanMembershipsMissingUser,
      orphanMembershipsMissingOrganization,
      organizationsWithoutOwner,
      organizationsWithoutMembers,
      organizationsWithMembersButNoOwner,
      membershipsWithUnknownRole,
      unverifiedUsers,
      usersWithoutOrganization,
      multiOrganizationUsers,
      personalWorkspacesToCreate: usersWithoutOrganization,
    },
  };

  if (exportUsers) {
    const exportIds = new Set(
      exportUsers
        .map((exportUser) => exportUser.id)
        .filter((id): id is string => typeof id === "string"),
    );

    if (exportIds.size > 0) {
      report.exportComparison = {
        exportUsers: exportUsers.length,
        authUsers: snapshot.users.length,
        missingFromAuth: [...exportIds].filter((id) => !userIds.has(id)).length,
        missingFromExport: [...userIds].filter((id) => !exportIds.has(id))
          .length,
      };
    } else {
      report.exportComparison = {
        exportUsers: exportUsers.length,
        authUsers: snapshot.users.length,
        missingFromAuth: 0,
        missingFromExport: 0,
      };
    }
  }

  return report;
}

export function assertReportIsSafeToApply(report: AuthMigrationReport): void {
  if (report.issues.duplicateEmails > 0) {
    throw new AuthMigrationError(
      `Cannot apply: ${report.issues.duplicateEmails} duplicate email address group(s) found.`,
    );
  }

  if (report.issues.membershipsWithUnknownRole > 0) {
    throw new AuthMigrationError(
      `Cannot apply: ${report.issues.membershipsWithUnknownRole} membership(s) use an unknown role.`,
    );
  }

  if (
    report.exportComparison &&
    (report.exportComparison.exportUsers !==
      report.exportComparison.authUsers ||
      report.exportComparison.missingFromAuth > 0 ||
      report.exportComparison.missingFromExport > 0)
  ) {
    throw new AuthMigrationError(
      "Cannot apply: the Clerk export and the auth user table do not reconcile.",
    );
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function normalizeSlug(slug: string): string {
  return slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
