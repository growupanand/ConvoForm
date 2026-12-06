import { createHash } from "node:crypto";

const PERSONAL_WORKSPACE_NAME_LIMIT = 80;
const PERSONAL_WORKSPACE_SUFFIX = "'s workspace";

export type AuthMigrationRole = "owner" | "admin" | "member";

export function normalizeLegacyRole(role: string): AuthMigrationRole | null {
  switch (role) {
    case "org:admin":
      return "owner";
    case "org:member":
      return "member";
    case "owner":
    case "admin":
    case "member":
      return role;
    default:
      return null;
  }
}

export function personalWorkspaceName(name: string | null | undefined): string {
  const firstName = name?.trim().split(/\s+/)[0];
  if (!firstName) {
    return "Personal workspace";
  }

  return `${firstName.slice(0, PERSONAL_WORKSPACE_NAME_LIMIT)}${PERSONAL_WORKSPACE_SUFFIX}`;
}

export function personalWorkspaceHash(userId: string) {
  return createHash("sha256").update(userId).digest("hex");
}

export function personalWorkspaceOrganizationId(userId: string): string {
  return `pw_${personalWorkspaceHash(userId).slice(0, 24)}`;
}

export function personalWorkspaceSlug(userId: string): string {
  return `personal-${personalWorkspaceHash(userId).slice(0, 16)}`;
}
