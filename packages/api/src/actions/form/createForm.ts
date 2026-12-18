import type { analytics } from "@convoform/analytics";
import { eq } from "@convoform/db";
import {
  DEFAULT_FORM_TONE,
  form,
  formDesign,
  formField,
  formVersion,
  type insertFormFieldSchema,
  newFormSchema,
} from "@convoform/db/src/schema";
import {
  DEFAULT_FORM_DESIGN,
  FORM_SECTIONS_ENUMS_VALUES,
} from "@convoform/db/src/schema/formDesigns/constants";
import { hashFormVersionSnapshot } from "@convoform/db/src/schema/formVersions/hash";
import { buildFormVersionSnapshot } from "@convoform/db/src/schema/formVersions/snapshot";
import { enforceRateLimit } from "@convoform/rate-limiter";
import { z } from "zod/v4";
import type { TRPCContext } from "../../trpc";

type Analytics = typeof analytics;

const createFormInputSchema = newFormSchema.extend({
  organizationId: z.string(),
});
export type CreateFormInput = z.infer<typeof createFormInputSchema>;

type Context = Pick<TRPCContext, "db"> & {
  userId: string;
  analytics?: Analytics;
};

export async function createForm(ctx: Context, input: CreateFormInput) {
  if (!ctx.userId) {
    throw new Error("User not found");
  }

  await enforceRateLimit.CORE_CREATE(ctx.userId);

  return await ctx.db.transaction(async (tx) => {
    // Create new form
    const [savedForm] = await tx
      .insert(form)
      .values({
        userId: ctx.userId,
        organizationId: input.organizationId,
        name: input.name,
        overview: input.overview,
        welcomeScreenCTALabel: input.welcomeScreenCTALabel,
        welcomeScreenTitle: input.welcomeScreenTitle,
        welcomeScreenMessage: input.welcomeScreenMessage,
        tone: input.tone ?? DEFAULT_FORM_TONE,
        isAIGenerated: input.isAIGenerated,
        isPublished: input.isPublished,
        endScreenCTAUrl: input.endScreenCTAUrl,
        endScreenCTALabel: input.endScreenCTALabel,
        googleFormId: input.googleFormId,
        hiddenFields: input.hiddenFields ?? [],
      })
      .returning();
    if (!savedForm) {
      throw new Error("Failed to create form");
    }

    await ctx.analytics?.track("form:create", {
      distinctId: ctx.userId,
      properties: {
        ...savedForm,
        importedFromGoogleForms: Boolean(input.googleFormId),
      },
      groups: {
        organization: savedForm.organizationId,
      },
    });

    // Create new form fields
    const emptyFormField: z.infer<typeof insertFormFieldSchema> = {
      fieldName: "",
      formId: savedForm.id,
      fieldDescription: "",
      fieldConfiguration: {
        inputType: "text",
        inputConfiguration: {},
      },
    };
    const givenFormFields = input.formFields.map((field) => ({
      ...field,
      formId: savedForm.id,
    }));
    const savedFormFields = await tx
      .insert(formField)
      .values(givenFormFields.length > 0 ? givenFormFields : [emptyFormField])
      .returning();

    if (!savedFormFields) {
      throw new Error("Failed to create form fields");
    }

    if (givenFormFields.length > 0) {
      for (const field of savedFormFields) {
        await ctx.analytics?.track("formField:create", {
          distinctId: ctx.userId,
          properties: {
            ...field,
          },
          groups: {
            organization: savedForm.organizationId,
          },
        });
      }
    }

    // Add form fields order
    const formFieldsOrders = savedFormFields.map((field) => field.id);
    await tx
      .update(form)
      .set({ formFieldsOrders })
      .where(eq(form.id, savedForm.id))
      .returning();

    // Create form Design configuration before the first snapshot so the
    // published version includes the default designs.
    const savedFormDesigns = FORM_SECTIONS_ENUMS_VALUES.map((screenType) => ({
      formId: savedForm.id,
      organizationId: input.organizationId,
      screenType,
      ...DEFAULT_FORM_DESIGN,
      useDefaultDesign: true,
      theme: null,
    }));

    await tx.insert(formDesign).values(savedFormDesigns);

    // New forms start open, so their first version is created immediately.
    if (savedForm.isPublished) {
      const snapshot = buildFormVersionSnapshot(
        { ...savedForm, formFieldsOrders },
        savedFormFields,
        savedFormDesigns,
      );

      await tx.insert(formVersion).values({
        formId: savedForm.id,
        versionNumber: 1,
        publishedAt: savedForm.publishedAt ?? new Date(),
        publishedBy: ctx.userId,
        snapshot,
        snapshotHash: hashFormVersionSnapshot(snapshot),
      });
    }

    return {
      ...savedForm,
      formFields: [savedFormFields],
      formDesigns: savedFormDesigns,
    };
  });
}
