import { eq } from "@convoform/db";
import {
  aiProviderCredential,
  organizationAiSettings,
} from "@convoform/db/src/schema";
import type { ActionContext } from "../../types/actionContextType";

/**
 * Removes an organization's saved AI keys and model choices. Audit rows are
 * kept on purpose: they hold no secrets and record who managed the keys.
 */
export async function deleteOrganizationAiCredentials(
  organizationId: string,
  ctx: Pick<ActionContext, "db">,
): Promise<void> {
  await ctx.db.transaction(async (tx) => {
    await tx
      .delete(organizationAiSettings)
      .where(eq(organizationAiSettings.organizationId, organizationId));
    await tx
      .delete(aiProviderCredential)
      .where(eq(aiProviderCredential.organizationId, organizationId));
  });
}
