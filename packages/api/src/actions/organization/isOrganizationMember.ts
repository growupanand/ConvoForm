import type { ActionContext } from "../../types/actionContextType";
import { getOrganizationRole } from "./getOrganizationRole";

/** True when the user belongs to the organization, whatever their role. */
export async function isOrganizationMember(
  organizationId: string,
  userId: string | null | undefined,
  ctx: Pick<ActionContext, "db">,
): Promise<boolean> {
  return (await getOrganizationRole(organizationId, userId, ctx)) !== null;
}
