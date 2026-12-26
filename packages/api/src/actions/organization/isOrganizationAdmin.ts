import { and, eq } from "@convoform/db";
import { organizationMember } from "@convoform/db/src/schema";
import type { ActionContext } from "../../types/actionContextType";

const ADMIN_ROLES = ["owner", "admin"];

/** True when the user is an owner or admin of the organization. */
export async function isOrganizationAdmin(
  organizationId: string,
  userId: string,
  ctx: Pick<ActionContext, "db">,
): Promise<boolean> {
  const member = await ctx.db.query.organizationMember.findFirst({
    where: and(
      eq(organizationMember.userId, userId),
      eq(organizationMember.organizationId, organizationId),
    ),
    columns: { role: true },
  });

  // Better Auth stores multiple roles as a comma-separated string.
  return (
    member?.role.split(",").some((role) => ADMIN_ROLES.includes(role.trim())) ??
    false
  );
}
