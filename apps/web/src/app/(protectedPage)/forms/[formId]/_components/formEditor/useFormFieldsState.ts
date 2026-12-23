import {
  type FormField as FormFieldSchema,
  type Form as FormSchema,
  getSafeFormFieldsOrders,
} from "@convoform/db/src/schema";
import { useEffect, useRef, useState } from "react";

type State = {
  fieldsOrders: string[];
  formFields: FormFieldSchema[];
};

export type HandleUpdateFieldsOrder = (newFieldsOrder: string[]) => void;

export function useFormFieldsState(
  form: FormSchema & { formFields: FormFieldSchema[] },
) {
  const [state, setState] = useState<State>(() => ({
    fieldsOrders: getSafeFormFieldsOrders(form, form.formFields),
    formFields: form.formFields,
  }));

  const { fieldsOrders, formFields } = state;
  const lastServerOrdersRef = useRef(fieldsOrders.join("|"));

  useEffect(() => {
    const nextServerOrders = getSafeFormFieldsOrders(form, form.formFields);
    const nextServerOrdersKey = nextServerOrders.join("|");
    const serverOrdersChanged =
      nextServerOrdersKey !== lastServerOrdersRef.current;
    if (serverOrdersChanged) {
      lastServerOrdersRef.current = nextServerOrdersKey;
    }

    setState((cs) => ({
      ...cs,
      formFields: form.formFields,
      fieldsOrders: serverOrdersChanged ? nextServerOrders : cs.fieldsOrders,
    }));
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
