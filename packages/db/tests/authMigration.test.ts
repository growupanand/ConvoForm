import { describe, expect, it } from "bun:test";

import {
  normalizeLegacyRole,
  personalWorkspaceName,
  personalWorkspaceOrganizationId,
  personalWorkspaceSlug,
} from "../src/authMigrationIdentity";
import {
  AuthMigrationError,
  type AuthMigrationSnapshot,
  analyzeAuthMigration,
  assertNoCredentialSecrets,
  assertReportIsSafeToApply,
  extractExportUsers,
} from "../src/authMigrationReport";

const createdAt = new Date("2026-01-01T00:00:00.000Z");

function user(id: string, email: string, name = "Test User") {
  return { id, email, name, emailVerified: true, createdAt };
}

function organization(id: string, isPersonal = false) {
  return {
    id,
    name: "Org",
    slug: `slug-${id}`,
    isPersonal,
    createdAt,
  };
}

function membership(
  id: string,
  userId: string,
  organizationId: string,
  role = "owner",
) {
  return { id, userId, organizationId, role, createdAt };
}

function snapshot(
  overrides: Partial<AuthMigrationSnapshot> = {},
): AuthMigrationSnapshot {
  return {
    users: [user("user_1", "one@example.com")],
    organizations: [organization("org_1")],
    memberships: [membership("member_1", "user_1", "org_1")],
    ...overrides,
  };
}

describe("normalizeLegacyRole", () => {
  it("maps Clerk admins to owners", () => {
    expect(normalizeLegacyRole("org:admin")).toBe("owner");
  });

  it("maps Clerk members to members", () => {
    expect(normalizeLegacyRole("org:member")).toBe("member");
  });

  it("keeps better-auth roles", () => {
    expect(normalizeLegacyRole("owner")).toBe("owner");
    expect(normalizeLegacyRole("admin")).toBe("admin");
    expect(normalizeLegacyRole("member")).toBe("member");
  });

  it("reports unknown roles", () => {
    expect(normalizeLegacyRole("org:something")).toBeNull();
  });
});

describe("personal workspace identity", () => {
  it("uses the first name", () => {
    expect(personalWorkspaceName("Ava Stone")).toBe("Ava's workspace");
  });

  it("falls back when there is no name", () => {
    expect(personalWorkspaceName(undefined)).toBe("Personal workspace");
    expect(personalWorkspaceName("   ")).toBe("Personal workspace");
  });

  it("is deterministic per user", () => {
    expect(personalWorkspaceOrganizationId("user_1")).toBe(
      personalWorkspaceOrganizationId("user_1"),
    );
    expect(personalWorkspaceSlug("user_1")).toBe(
      personalWorkspaceSlug("user_1"),
    );
    expect(personalWorkspaceOrganizationId("user_1")).not.toBe(
      personalWorkspaceOrganizationId("user_2"),
    );
  });
});

describe("analyzeAuthMigration", () => {
  it("counts a magic-link-only user with no organization", () => {
    const report = analyzeAuthMigration(
      snapshot({
        users: [user("user_1", "one@example.com")],
        organizations: [],
        memberships: [],
      }),
    );

    expect(report.issues.usersWithoutOrganization).toBe(1);
    expect(report.issues.personalWorkspacesToCreate).toBe(1);
  });

  it("counts multi-organization users", () => {
    const report = analyzeAuthMigration(
      snapshot({
        organizations: [organization("org_1"), organization("org_2")],
        memberships: [
          membership("member_1", "user_1", "org_1"),
          membership("member_2", "user_1", "org_2"),
        ],
      }),
    );

    expect(report.issues.multiOrganizationUsers).toBe(1);
    expect(report.issues.usersWithoutOrganization).toBe(0);
  });

  it("detects duplicate emails case-insensitively", () => {
    const report = analyzeAuthMigration(
      snapshot({
        users: [
          user("user_1", "same@example.com"),
          user("user_2", "Same@Example.com"),
        ],
        memberships: [
          membership("member_1", "user_1", "org_1"),
          membership("member_2", "user_2", "org_1"),
        ],
      }),
    );

    expect(report.issues.duplicateEmails).toBe(1);
    expect(report.issues.duplicateEmailRows).toBe(2);
    expect(() => assertReportIsSafeToApply(report)).toThrow(AuthMigrationError);
  });

  it("detects orphan memberships", () => {
    const report = analyzeAuthMigration(
      snapshot({
        memberships: [membership("member_1", "missing", "org_1")],
      }),
    );

    expect(report.issues.orphanMemberships).toBe(1);
    expect(report.issues.orphanMembershipsMissingUser).toBe(1);
    expect(report.issues.orphanMembershipsMissingOrganization).toBe(0);
    expect(() => assertReportIsSafeToApply(report)).not.toThrow();
  });

  it("detects organizations without an owner", () => {
    const report = analyzeAuthMigration(
      snapshot({
        memberships: [membership("member_1", "user_1", "org_1", "member")],
      }),
    );

    expect(report.issues.organizationsWithoutOwner).toBe(1);
    expect(report.issues.organizationsWithoutMembers).toBe(0);
    expect(report.issues.organizationsWithMembersButNoOwner).toBe(1);
  });

  it("detects unknown roles", () => {
    const report = analyzeAuthMigration(
      snapshot({
        memberships: [
          membership("member_1", "user_1", "org_1", "org:something"),
        ],
      }),
    );

    expect(report.issues.membershipsWithUnknownRole).toBe(1);
    expect(() => assertReportIsSafeToApply(report)).toThrow(AuthMigrationError);
  });

  it("is stable across re-runs", () => {
    const input = snapshot();
    expect(analyzeAuthMigration(input)).toEqual(analyzeAuthMigration(input));
  });

  it("counts duplicate organization ids and memberships", () => {
    const report = analyzeAuthMigration(
      snapshot({
        organizations: [
          organization("org_1"),
          organization("org_1"),
          organization("org_2"),
        ],
        memberships: [
          membership("member_1", "user_1", "org_1"),
          membership("member_2", "user_1", "org_1"),
        ],
      }),
    );

    expect(report.issues.duplicateOrganizationIds).toBe(1);
    expect(report.issues.duplicateOrganizationIdRows).toBe(2);
    expect(report.issues.duplicateMemberships).toBe(1);
    expect(report.issues.duplicateMembershipRows).toBe(2);
  });

  it("counts normalized slug collisions", () => {
    const report = analyzeAuthMigration(
      snapshot({
        organizations: [
          { ...organization("org_1"), slug: "Acme Inc" },
          { ...organization("org_2"), slug: "acme-inc" },
        ],
        memberships: [
          membership("member_1", "user_1", "org_1"),
          membership("member_2", "user_1", "org_2"),
        ],
      }),
    );

    expect(report.issues.duplicateOrganizationSlugs).toBe(1);
    expect(report.issues.duplicateOrganizationSlugRows).toBe(2);
  });

  it("reconciles a user whose Google email matches the existing row", () => {
    const report = analyzeAuthMigration(snapshot(), [
      { id: "user_1", primary_email: "one@example.com", provider: "google" },
    ]);

    expect(report.exportComparison).toEqual({
      exportUsers: 1,
      authUsers: 1,
      missingFromAuth: 0,
      missingFromExport: 0,
    });
    expect(() => assertReportIsSafeToApply(report)).not.toThrow();
  });

  it("reconciles a Clerk export by id", () => {
    const report = analyzeAuthMigration(snapshot(), [
      { id: "user_1" },
      { id: "user_2" },
    ]);

    expect(report.exportComparison).toEqual({
      exportUsers: 2,
      authUsers: 1,
      missingFromAuth: 1,
      missingFromExport: 0,
    });
    expect(() => assertReportIsSafeToApply(report)).toThrow(AuthMigrationError);
  });
});

describe("Clerk export safety", () => {
  it("accepts a thin export", () => {
    expect(() =>
      assertNoCredentialSecrets([{ id: "user_1", primary_email: "a@b.c" }]),
    ).not.toThrow();
  });

  it("stops when a password digest is present", () => {
    expect(() =>
      assertNoCredentialSecrets([{ id: "user_1", password_digest: "hash" }]),
    ).toThrow(AuthMigrationError);
  });

  it("stops when a TOTP secret is present", () => {
    expect(() =>
      assertNoCredentialSecrets([{ id: "user_1", totp_secret: "totp" }]),
    ).toThrow(AuthMigrationError);
  });

  it("finds users in the supported export shapes", () => {
    expect(extractExportUsers([{ id: "1" }])).toHaveLength(1);
    expect(extractExportUsers({ users: [{ id: "1" }] })).toHaveLength(1);
    expect(extractExportUsers({ data: [{ id: "1" }] })).toHaveLength(1);
    expect(extractExportUsers({ results: [{ id: "1" }] })).toHaveLength(1);
    expect(extractExportUsers({ nothing: true })).toHaveLength(0);
  });
});
