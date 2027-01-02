import { eq, inArray } from "@convoform/db";
import {
  channelConnection,
  form,
  formIntegration,
  webhookEndpoint,
} from "@convoform/db/src/schema";
import type { ActionContext } from "../../types/actionContextType";

/**
 * Stops an organization from collecting or sending data: its forms close, and
 * its bots, webhooks and integrations turn off.
 *
 * Forms and responses are kept on purpose. Nobody can open them once the
 * organization is gone, and they can still be restored or deleted on request.
 */
export async function closeOrganizationForms(
  organizationId: string,
  ctx: Pick<ActionContext, "db">,
): Promise<void> {
  const updatedAt = new Date();

  await ctx.db.transaction(async (tx) => {
    await tx
      .update(form)
      .set({ isPublished: false, updatedAt })
      .where(eq(form.organizationId, organizationId));
    await tx
      .update(channelConnection)
      .set({ enabled: false, updatedAt })
      .where(eq(channelConnection.organizationId, organizationId));
    await tx
      .update(webhookEndpoint)
      .set({ enabled: false, updatedAt })
      .where(eq(webhookEndpoint.organizationId, organizationId));
    await tx
      .update(formIntegration)
      .set({ enabled: false })
      .where(
        inArray(
          formIntegration.formId,
          tx
            .select({ id: form.id })
            .from(form)
            .where(eq(form.organizationId, organizationId)),
        ),
      );
  });
}
