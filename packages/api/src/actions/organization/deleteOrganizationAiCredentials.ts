import { eq } from "@convoform/db";
import {
  aiConversationUsage,
  aiFallbackUsage,
  aiProviderCredential,
  organizationAiSettings,
} from "@convoform/db/src/schema";
import type { ActionContext } from "../../types/actionContextType";

/**
 * Removes an organization's saved AI keys, model choices and usage counts. Audit rows
 * are kept on purpose: they hold no secrets and record who managed the keys.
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
    await tx
      .delete(aiFallbackUsage)
      .where(eq(aiFallbackUsage.organizationId, organizationId));
    await tx
      .delete(aiConversationUsage)
      .where(eq(aiConversationUsage.organizationId, organizationId));
  });
}
