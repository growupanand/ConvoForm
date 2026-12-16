import { alias, and, count, eq } from "@convoform/db";
import { conversation, form, notOwnerPreview } from "@convoform/db/src/schema";
import type { ActionContext } from "../../types/actionContextType";

export async function getOrganizationFormsCountByFormId(
  formId: string,
  ctx: ActionContext,
) {
  // Count all responses for all forms in the same organization as the input form.
  // Owner previews are not responses and do not count toward plan limits.
  // Use a single optimized query with form table aliasing to avoid subquery
  const targetForm = alias(form, "targetForm");
  const query = ctx.db
    .select({ value: count() })
    .from(conversation)
    .innerJoin(form, eq(conversation.formId, form.id))
    .innerJoin(targetForm, eq(form.organizationId, targetForm.organizationId))
    .where(and(eq(targetForm.id, formId), notOwnerPreview(conversation)));

  const [result] = await query;

  return result?.value;
}
