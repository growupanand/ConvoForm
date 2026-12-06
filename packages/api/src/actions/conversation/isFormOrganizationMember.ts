import { and, eq } from "@convoform/db";
import { organizationMember } from "@convoform/db/src/schema";
import type { ActionContext } from "../../types/actionContextType";

export async function isFormOrganizationMember(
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
