import { createAccessControl } from "better-auth/plugins/access";
import {
  adminAc,
  defaultStatements,
  memberAc,
  ownerAc,
} from "better-auth/plugins/organization/access";

/**
 * Actions that need more than organization membership. Reading forms, settings
 * and responses is open to every member, so it has no entry here.
 */
const appStatements = {
  form: ["create", "update", "publish", "delete"],
  response: ["export", "delete"],
  webhook: ["manage"],
  channel: ["manage"],
  integration: ["manage"],
  aiProvider: ["manage"],
} as const;

const statements = { ...defaultStatements, ...appStatements } as const;

export const accessControl = createAccessControl(statements);

/**
 * The single definition of what each organization role can do. Better Auth, the
 * API and the web app all read it.
 *
 * - `owner`: everything
 * - `admin`: everything except renaming or deleting the organization
 * - `member`: read-only, plus exporting responses
 */
export const organizationRoles = {
  owner: accessControl.newRole({ ...ownerAc.statements, ...appStatements }),
  admin: accessControl.newRole({
    ...adminAc.statements,
    ...appStatements,
    organization: [],
  }),
  member: accessControl.newRole({
    ...memberAc.statements,
    response: ["export"],
  }),
};

export type OrganizationPermissions = {
  [Resource in keyof typeof statements]?: (typeof statements)[Resource][number][];
};

/** True when one of the member's roles grants every requested permission. */
export function roleHasPermission(
  role: string | null | undefined,
  permissions: OrganizationPermissions,
): boolean {
  if (!role) {
    return false;
  }

  // Better Auth stores multiple roles as a comma-separated string.
  return role
    .split(",")
    .some(
      (name) =>
        organizationRoles[
          name.trim() as keyof typeof organizationRoles
        ]?.authorize(permissions).success ?? false,
    );
}
