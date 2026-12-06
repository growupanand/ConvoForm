import { asc, eq } from "drizzle-orm";

import {
  personalWorkspaceHash,
  personalWorkspaceName,
  personalWorkspaceOrganizationId,
  personalWorkspaceSlug,
} from "./authMigrationIdentity";
import { db } from "./db";
import { organization, organizationMember, user } from "./schema";

export {
  normalizeLegacyRole,
  personalWorkspaceName,
  personalWorkspaceOrganizationId,
  personalWorkspaceSlug,
} from "./authMigrationIdentity";

type EnsurePersonalWorkspaceInput = {
  userId: string;
  userName?: string | null;
};

/**
 * Creates the personal workspace for a user who has no organization yet.
 *
 * The organization id and slug are derived from the user id, so running this
 * more than once (or from two parallel sessions) resolves to the same rows.
 */
export async function ensurePersonalWorkspace({
  userId,
  userName,
}: EnsurePersonalWorkspaceInput): Promise<string> {
  const organizationId = personalWorkspaceOrganizationId(userId);

  await db.transaction(async (tx) => {
    await tx
      .insert(organization)
      .values({
        id: organizationId,
        name: personalWorkspaceName(userName),
        slug: personalWorkspaceSlug(userId),
        isPersonal: true,
      })
      .onConflictDoNothing({ target: organization.id });

    await tx
      .insert(organizationMember)
      .values({
        id: `pw_member_${personalWorkspaceHash(userId).slice(0, 24)}`,
        organizationId,
        userId,
        role: "owner",
      })
      .onConflictDoNothing({
        target: [organizationMember.userId, organizationMember.organizationId],
      });
  });

  return organizationId;
}

/**
 * Chooses the organization a new session should start in.
 *
 * A personal workspace wins, otherwise the oldest membership is used. Users
 * with no membership get a personal workspace on the spot, which keeps the
 * onboarding flow from showing an empty organization picker.
 */
export async function resolveActiveOrganizationForUser(
  userId: string,
): Promise<string | undefined> {
  const memberships = await db
    .select({
      organizationId: organizationMember.organizationId,
      isPersonal: organization.isPersonal,
      memberCreatedAt: organizationMember.createdAt,
    })
    .from(organizationMember)
    .innerJoin(
      organization,
      eq(organization.id, organizationMember.organizationId),
    )
    .where(eq(organizationMember.userId, userId))
    .orderBy(asc(organizationMember.createdAt));

  if (memberships.length > 0) {
    return (
      memberships.find((membership) => membership.isPersonal)?.organizationId ??
      memberships[0]?.organizationId
    );
  }

  const [existingUser] = await db
    .select({ name: user.name })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);

  return ensurePersonalWorkspace({
    userId,
    userName: existingUser?.name,
  });
}
