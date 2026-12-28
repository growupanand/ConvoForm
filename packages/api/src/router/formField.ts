import { and, eq, exists, ne, sql } from "@convoform/db";
import {
  type TranslationField,
  form,
  formField,
  insertFormFieldSchema,
  patchFormFieldSchema,
  pruneTranslations,
  remapOptionTranslationKeys,
  updateFormFieldSchema,
} from "@convoform/db/src/schema";

import { enforceRateLimit } from "@convoform/rate-limiter";
import { TRPCError } from "@trpc/server";
import { formNotFoundError, formOrgWhere } from "../lib/formAccess";
import { orgPermissionProcedure } from "../procedures/orgPermissionProcedure";
import { type TRPCContext, createTRPCRouter } from "../trpc";

type FormFieldAccessContext = {
  db: TRPCContext["db"];
  orgId: string;
  userId: string;
};

function formFieldOrgWhere(ctx: FormFieldAccessContext, formFieldId: string) {
  return and(
    eq(formField.id, formFieldId),
    exists(
      ctx.db
        .select({ id: form.id })
        .from(form)
        .where(
          and(
            eq(form.id, formField.formId),
            eq(form.organizationId, ctx.orgId),
          ),
        ),
    ),
  );
}

function formFieldNotFoundError() {
  return new TRPCError({
    code: "NOT_FOUND",
    message: "Form field not found",
  });
}

/**
 * Server-side version of the editor's one-video-per-form rule. The selector
 * disables the option, but an API caller could still try to add a second one.
 */
async function assertVideoFieldAllowed(
  ctx: FormFieldAccessContext,
  opts: {
    formId: string;
    inputType: string;
    excludeFieldId?: string;
  },
) {
  if (opts.inputType !== "video") {
    return;
  }

  const [existingVideoField] = await ctx.db
    .select({ id: formField.id })
    .from(formField)
    .where(
      and(
        eq(formField.formId, opts.formId),
        sql`${formField.fieldConfiguration}->>'inputType' = 'video'`,
        opts.excludeFieldId ? ne(formField.id, opts.excludeFieldId) : undefined,
      ),
    )
    .limit(1);

  if (existingVideoField) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Only one video field is allowed per form.",
    });
  }
}

async function getFormFieldForUpdate(
  ctx: FormFieldAccessContext,
  formFieldId: string,
) {
  const [existingField] = await ctx.db
    .select({
      id: formField.id,
      formId: formField.formId,
      fieldConfiguration: formField.fieldConfiguration,
    })
    .from(formField)
    .where(formFieldOrgWhere(ctx, formFieldId))
    .limit(1);

  if (!existingField) {
    throw formFieldNotFoundError();
  }

  return existingField;
}

/**
 * Remove translations for fields, options and child fields that no longer
 * exist. Reads already ignore orphans, but pruning keeps the draft's stored
 * translations small and its JSON easy to inspect.
 */
async function pruneFormTranslations(
  ctx: FormFieldAccessContext,
  formId: string,
  previousFields: ReadonlyArray<
    Pick<TranslationField, "id" | "fieldConfiguration">
  > = [],
) {
  const formWithFields = await ctx.db.query.form.findFirst({
    where: formOrgWhere(ctx, formId),
    with: { formFields: true },
  });

  if (!formWithFields) return;

  const { formFields, ...formRow } = formWithFields;
  const translations = pruneTranslations(
    {
      ...formRow,
      translations: remapOptionTranslationKeys(
        formRow.translations,
        formFields,
        previousFields,
      ),
    },
    formFields,
  );

  if (JSON.stringify(translations) === JSON.stringify(formRow.translations)) {
    return;
  }

  await ctx.db.update(form).set({ translations }).where(eq(form.id, formId));
}

export const formFieldRouter = createTRPCRouter({
  // Create form field
  createFormField: orgPermissionProcedure({ form: ["update"] })
    .input(insertFormFieldSchema)
    .mutation(async ({ input, ctx }) => {
      await enforceRateLimit.CORE_CREATE(ctx.userId);

      const existForm = await ctx.db.query.form.findFirst({
        where: formOrgWhere(ctx, input.formId),
        columns: { formFieldsOrders: true },
        with: {
          formFields: {
            columns: { id: true },
          },
        },
      });
      if (!existForm) {
        throw formNotFoundError();
      }

      await assertVideoFieldAllowed(ctx, {
        formId: input.formId,
        inputType: input.fieldConfiguration.inputType,
      });

      // Save new form field in database
      const [savedFormField] = await ctx.db
        .insert(formField)
        .values({
          ...input,
        })
        .returning();
      if (!savedFormField) {
        throw new Error("Failed to create form field");
      }

      await ctx.analytics.track("formField:create", {
        distinctId: ctx.userId,
        properties: savedFormField,
      });

      // Update form fields orders
      let updatedFormFieldsOrders: string[] = [];
      const existFormFieldsOrders = existForm.formFieldsOrders || [];
      // If form fields orders exist and all form fields are in the orders, otherwise we will reset the form fields
      const shouldResetFormFieldsOrders =
        existFormFieldsOrders.length === 0 ||
        existFormFieldsOrders.length !== existForm.formFields.length;

      if (!shouldResetFormFieldsOrders) {
        updatedFormFieldsOrders = [...existFormFieldsOrders, savedFormField.id];
      }

      if (shouldResetFormFieldsOrders) {
        const exitFormFieldsIds = existForm.formFields.map((field) => field.id);
        updatedFormFieldsOrders = [...exitFormFieldsIds, savedFormField.id];
      }

      await ctx.db
        .update(form)
        .set({ formFieldsOrders: updatedFormFieldsOrders })
        .where(formOrgWhere(ctx, input.formId))
        .returning();
    }),

  // Patch partial form field
  patchFormField: orgPermissionProcedure({ form: ["update"] })
    .input(patchFormFieldSchema)
    .mutation(async ({ input, ctx }) => {
      await enforceRateLimit.CORE_EDIT(ctx.userId);

      const { id, ...updatedData } = input;

      const existingField = await getFormFieldForUpdate(ctx, id);
      await assertVideoFieldAllowed(ctx, {
        formId: existingField.formId,
        inputType:
          updatedData.fieldConfiguration?.inputType ??
          existingField.fieldConfiguration.inputType,
        excludeFieldId: id,
      });

      const [updatedFormField] = await ctx.db
        .update(formField)
        .set({
          ...updatedData,
        })
        .where(formFieldOrgWhere(ctx, id))
        .returning();

      if (!updatedFormField) {
        throw formFieldNotFoundError();
      }

      await ctx.analytics.track("formField:update", {
        distinctId: ctx.userId,
        properties: input,
      });

      await pruneFormTranslations(ctx, existingField.formId, [existingField]);
    }),

  // Update the whole form field
  updateFormField: orgPermissionProcedure({ form: ["update"] })
    .input(updateFormFieldSchema)
    .mutation(async ({ input, ctx }) => {
      await enforceRateLimit.CORE_EDIT(ctx.userId);

      const { id, ...updatedData } = input;

      const existingField = await getFormFieldForUpdate(ctx, id);
      await assertVideoFieldAllowed(ctx, {
        formId: existingField.formId,
        inputType: updatedData.fieldConfiguration.inputType,
        excludeFieldId: id,
      });

      const [updatedFormField] = await ctx.db
        .update(formField)
        .set({
          ...updatedData,
        })
        .where(formFieldOrgWhere(ctx, id))
        .returning();
      if (!updatedFormField) {
        throw formFieldNotFoundError();
      }

      await ctx.analytics.track("formField:update", {
        distinctId: ctx.userId,
        properties: input,
      });

      await pruneFormTranslations(ctx, updatedFormField.formId, [
        existingField,
      ]);
    }),

  // Delete form field
  deleteFormField: orgPermissionProcedure({ form: ["update"] })
    .input(updateFormFieldSchema.pick({ id: true }))
    .mutation(async ({ input, ctx }) => {
      const { id } = input;
      const [deletedFormField] = await ctx.db
        .delete(formField)
        .where(formFieldOrgWhere(ctx, id))
        .returning();
      if (!deletedFormField) {
        throw formFieldNotFoundError();
      }

      await ctx.analytics.track("formField:delete", {
        distinctId: ctx.userId,
        properties: deletedFormField,
      });

      // Update form fields orders
      const existForm = await ctx.db.query.form.findFirst({
        where: formOrgWhere(ctx, deletedFormField.formId),
        columns: { formFieldsOrders: true },
        with: {
          formFields: {
            columns: { id: true },
          },
        },
      });

      if (!existForm) {
        throw formNotFoundError();
      }

      const existFormFieldsOrders = existForm.formFieldsOrders || [];
      const updatedFormFieldsOrders = existFormFieldsOrders.filter(
        (fieldId) => fieldId !== deletedFormField.id,
      );
      const [updatedForm] = await ctx.db
        .update(form)
        .set({ formFieldsOrders: updatedFormFieldsOrders })
        .where(formOrgWhere(ctx, deletedFormField.formId))
        .returning();

      if (!updatedForm) {
        throw new Error("Failed to update form fields orders");
      }

      await pruneFormTranslations(ctx, deletedFormField.formId);

      return deletedFormField;
    }),
});
