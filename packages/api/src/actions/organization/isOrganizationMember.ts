import { and, eq } from "@convoform/db";
import { organizationMember } from "@convoform/db/src/schema";
import type { ActionContext } from "../../types/actionContextType";

/**
 * The only source of truth for organization access.
 *
 * A session's activeOrganizationId is a pointer, not an authorization claim:
 * a member can be removed while their session still points at the org.
 */
export async function isOrganizationMember(
  organizationId: string,
  userId: string | null | undefined,
  ctx: Pick<ActionContext, "db">,
): Promise<boolean> {
  if (!userId) {
    return false;
  }

  const member = await ctx.db.query.organizationMember.findFirst({
    where: and(
      eq(organizationMember.userId, userId),
      eq(organizationMember.organizationId, organizationId),
    ),
    columns: { id: true },
  });

  return member != null;
}
