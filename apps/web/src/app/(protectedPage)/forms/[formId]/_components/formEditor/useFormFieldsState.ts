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

export function useFormFieldsState(
  form: FormSchema & { formFields: FormFieldSchema[] },
) {
  const [state, setState] = useState<State>({
    fieldsOrders: getSafeFormFieldsOrders(form, form.formFields),
    formFields: form.formFields,
  });

  const { fieldsOrders, formFields } = state;

  useEffect(() => {
    setState((cs) => ({
      ...cs,
      formFields: form.formFields,
      fieldsOrders: getSafeFormFieldsOrders(form, form.formFields),
    }));
  }, [form.formFields]);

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
