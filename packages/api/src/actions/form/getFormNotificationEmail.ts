import { asc, eq } from "@convoform/db";
import { organizationMember, user } from "@convoform/db/src/schema";
import type { ActionContext } from "../../types/actionContextType";

/**
 * Who gets emails about a form: its creator while they are still in the
 * organization, otherwise the organization's longest-standing owner. Returns
 * null when nobody in the organization can be told.
 */
export async function getFormNotificationEmail(
  form: { organizationId: string; userId: string },
  ctx: Pick<ActionContext, "db">,
): Promise<string | null> {
  const members = await ctx.db
    .select({
      userId: organizationMember.userId,
      role: organizationMember.role,
      email: user.email,
    })
    .from(organizationMember)
    .innerJoin(user, eq(organizationMember.userId, user.id))
    .where(eq(organizationMember.organizationId, form.organizationId))
    .orderBy(asc(organizationMember.createdAt));

  const recipient =
    members.find((member) => member.userId === form.userId) ??
    members.find((member) => isOwner(member.role));

  return recipient?.email ?? null;
}

/** Better Auth stores multiple roles as a comma-separated string. */
function isOwner(role: string) {
  return role.split(",").some((name) => name.trim() === "owner");
}
