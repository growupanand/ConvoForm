import { and, count, eq, like } from "@convoform/db";
import { organizationMember } from "@convoform/db/src/schema";
import type { ActionContext } from "../../types/actionContextType";

/** Each organization gets its own free allowance, so one person can't own many. */
export const MAX_OWNED_ORGANIZATIONS = 10;

/** True when the user can't create another organization. Invitations don't count. */
export async function hasReachedOrganizationLimit(
  userId: string,
  ctx: Pick<ActionContext, "db">,
): Promise<boolean> {
  const [owned] = await ctx.db
    .select({ total: count() })
    .from(organizationMember)
    .where(
      and(
        eq(organizationMember.userId, userId),
        like(organizationMember.role, "%owner%"),
      ),
    );

  return (owned?.total ?? 0) >= MAX_OWNED_ORGANIZATIONS;
}
