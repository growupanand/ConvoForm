import type { analytics } from "@convoform/analytics";
import {
  form,
  formToneInputSchema,
  updateFormSchema,
} from "@convoform/db/src/schema";
import { enforceRateLimit } from "@convoform/rate-limiter";
import { z } from "zod/v4";
import { formNotFoundError, formOrgWhere } from "../../lib/formAccess";
import type { TRPCContext } from "../../trpc";

type Analytics = typeof analytics;

export const updateFormInputSchema = updateFormSchema
  .omit({
    formFields: true,
    hiddenFields: true,
    // Language settings have dedicated procedures with their own validation.
    defaultLanguage: true,
    enabledLanguages: true,
    translations: true,
  })
  .extend({
    // Old clients may omit name or tone; only overwrite when explicitly provided.
    name: z.string().min(1).optional(),
    tone: formToneInputSchema.optional(),
  });

type UpdateFormInput = z.infer<typeof updateFormInputSchema>;

type Context = Pick<TRPCContext, "db"> & {
  userId: string;
  orgId: string;
  analytics?: Analytics;
};

export async function updateForm(ctx: Context, input: UpdateFormInput) {
  if (!ctx.userId) {
    throw new Error("User not found");
  }

  await enforceRateLimit.CORE_EDIT(ctx.userId);

  const [updatedForm] = await ctx.db
    .update(form)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      overview: input.overview,
      welcomeScreenCTALabel: input.welcomeScreenCTALabel,
      welcomeScreenTitle: input.welcomeScreenTitle,
      welcomeScreenMessage: input.welcomeScreenMessage,
      updatedAt: new Date(),
      formFieldsOrders: input.formFieldsOrders,
      ...(input.tone !== undefined ? { tone: input.tone } : {}),
    })
    .where(formOrgWhere(ctx, input.id))
    .returning();

  if (!updatedForm) {
    throw formNotFoundError();
  }

  await ctx.analytics?.track("form:update", {
    distinctId: ctx.userId,
    properties: input,
    groups: {
      organization: updatedForm.organizationId,
    },
  });

  return updatedForm;
}
