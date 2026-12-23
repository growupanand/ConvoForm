import {
  type FormField as FormFieldSchema,
  type Form as FormSchema,
  getSafeFormFieldsOrders,
} from "@convoform/db/src/schema";
import { useEffect, useState } from "react";

type State = {
  fieldsOrders: string[];
  formFields: FormFieldSchema[];
};

export type HandleUpdateFieldsOrder = (newFieldsOrder: string[]) => void;

function hasSameFieldIds(
  previousFields: FormFieldSchema[],
  nextFields: FormFieldSchema[],
) {
  if (previousFields.length !== nextFields.length) {
    return false;
  }
  const previousIds = new Set(previousFields.map((field) => field.id));
  return nextFields.every((field) => previousIds.has(field.id));
}

export function useFormFieldsState(
  form: FormSchema & { formFields: FormFieldSchema[] },
) {
  const [state, setState] = useState<State>(() => ({
    fieldsOrders: getSafeFormFieldsOrders(form, form.formFields),
    formFields: form.formFields,
  }));

  const { fieldsOrders, formFields } = state;

  useEffect(() => {
    setState((cs) => {
      const nextFields = form.formFields;
      const nextServerOrders = getSafeFormFieldsOrders(form, nextFields);
      const sameFieldSet = hasSameFieldIds(cs.formFields, nextFields);
      const localCoversServerOrder =
        cs.fieldsOrders.length === nextServerOrders.length &&
        nextServerOrders.every((id) => cs.fieldsOrders.includes(id));

      return {
        ...cs,
        formFields: nextFields,
        // Keep an optimistic local reorder across refetches. Only adopt server
        // order when fields were added or removed and the local list no longer
        // covers the server field set.
        fieldsOrders:
          sameFieldSet && localCoversServerOrder
            ? cs.fieldsOrders
            : nextServerOrders,
      };
    });
  }, [form.formFields, form.formFieldsOrders]);

  const handleUpdateFieldsOrder: HandleUpdateFieldsOrder = (newFieldsOrder) => {
    // Update instantly in the browser UI; the form editor's quiet autosave
    // persists the new order along with any other pending edits.
    setState((cs) => ({ ...cs, fieldsOrders: newFieldsOrder }));
  };

  return {
    fieldsOrders,
    formFields,
    handleUpdateFieldsOrder,
  };
}
