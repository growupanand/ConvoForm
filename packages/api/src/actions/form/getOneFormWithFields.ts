import type { OrganizationAi } from "@convoform/ai/src/byok/session";
import { eq } from "@convoform/db";
import {
  type Form,
  type FormField,
  form,
  getSafeFormFieldsOrders,
  restoreDateFields,
} from "@convoform/db/src/schema";
import { findFormWithOrganizationAi } from "../../lib/aiCredentials/organizationAi";
import type { ActionContext } from "../../types/actionContextType";

export async function getOneFormWithFields(formId: string, ctx: ActionContext) {
  const formWithFields = await ctx.db.query.form.findFirst({
    where: eq(form.id, formId),
    with: {
      formFields: true,
    },
    orderBy: (form, { asc }) => [asc(form.createdAt)],
  });

  return formWithFields && sortFormFields(formWithFields);
}

/**
 * The same form, plus the owner's encrypted AI keys from the same query. Keep
 * the keys on the server: they must never be added to the form.
 */
export async function getOneFormWithOrganizationAi(
  formId: string,
  ctx: ActionContext,
): Promise<
  | {
      form: ReturnType<typeof sortFormFields>;
      organizationAi: OrganizationAi | null;
    }
  | undefined
> {
  const result = await findFormWithOrganizationAi((aiRelations) =>
    ctx.db.query.form.findFirst({
      where: eq(form.id, formId),
      with: { formFields: true, ...aiRelations },
    }),
  );

  return (
    result && {
      form: sortFormFields(result.form),
      organizationAi: result.organizationAi,
    }
  );
}

function sortFormFields(formWithFields: Form & { formFields: FormField[] }) {
  const { formFields, ...restForm } = formWithFields;

  // Sort form fields
  const formFieldsOrders = getSafeFormFieldsOrders(restForm, formFields);
  const sortedFormFields = formFieldsOrders
    .map(
      // biome-ignore lint/style/noNonNullAssertion: ignored
      (id) => formFields.find((field) => field.id === id)!,
    )
    .map((field) => ({
      ...field,
      fieldConfiguration: restoreDateFields(field.fieldConfiguration),
    }));

  return {
    ...restForm,
    formFieldsOrders,
    formFields: sortedFormFields,
    formVersionId: null,
  };
}
