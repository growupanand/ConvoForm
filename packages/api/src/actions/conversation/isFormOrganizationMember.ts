import type { ActionContext } from "../../types/actionContextType";
import { isOrganizationMember } from "../organization/isOrganizationMember";

export async function isFormOrganizationMember(
  organizationId: string,
  userId: string | null | undefined,
  ctx: Pick<ActionContext, "db">,
): Promise<boolean> {
  return isOrganizationMember(organizationId, userId, ctx);
}
