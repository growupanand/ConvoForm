import { eq } from "@convoform/db";
import { formIntegration, formSpreadsheet } from "@convoform/db/src/schema";

import { roleHasPermission } from "../../lib/permissions";
import type { ActionContext } from "../../types/actionContextType";
import { getOrganizationRole } from "../organization/getOrganizationRole";

/**
 * A connection belongs to a person, but disconnecting it also removes it from
 * every form that uses it. So a view-only member cannot disconnect one that is
 * linked to a form in their organization.
 *
 * Every linked organization counts, not only the active one. Organizations the
 * person has left do not: nothing syncs there through their connection anymore.
 */
export async function canDisconnectIntegration(
  { integrationId, userId }: { integrationId: string; userId: string },
  ctx: Pick<ActionContext, "db">,
): Promise<boolean> {
  const [formLinks, spreadsheetLinks] = await Promise.all([
    ctx.db.query.formIntegration.findMany({
      where: eq(formIntegration.integrationId, integrationId),
      columns: { id: true },
      with: { form: { columns: { organizationId: true } } },
    }),
    ctx.db.query.formSpreadsheet.findMany({
      where: eq(formSpreadsheet.integrationId, integrationId),
      columns: { organizationId: true },
    }),
  ]);

  const organizationIds = new Set([
    ...formLinks.map(({ form }) => form.organizationId),
    ...spreadsheetLinks.map(({ organizationId }) => organizationId),
  ]);
  const roles = await Promise.all(
    [...organizationIds].map((organizationId) =>
      getOrganizationRole(organizationId, userId, ctx),
    ),
  );

  return roles.every(
    (role) =>
      role === null || roleHasPermission(role, { integration: ["manage"] }),
  );
}
