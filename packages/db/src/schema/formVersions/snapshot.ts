import { z } from "zod/v4";

import { selectFormFieldSchema } from "../formFields";
import type { FormField } from "../formFields";
import { selectFormSchema } from "../forms";
import type { Form } from "../forms";
import { getSafeFormFieldsOrders } from "../forms/utils";

/**
 * The form settings that are frozen into a version. Volatile bookkeeping
 * columns (`isPublished`, `publishedAt`, `createdAt`, `updatedAt`) stay on the
 * live `Form` row so a draft that is edited and reverted still hashes clean.
 */
export const formVersionSnapshotFormSchema = selectFormSchema.omit({
  isPublished: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
});

/**
 * A full, ordered snapshot of a form as it was published. Field ids are kept
 * so conversations, spreadsheet column mappings and webhooks can keep pointing
 * at the same field after the draft changes.
 */
export const formVersionSnapshotSchema = z.object({
  form: formVersionSnapshotFormSchema,
  formFields: selectFormFieldSchema.array(),
});

export type FormVersionSnapshot = z.infer<typeof formVersionSnapshotSchema>;
export type FormVersionSnapshotForm = z.infer<
  typeof formVersionSnapshotFormSchema
>;

/**
 * Build the snapshot that a publish would store right now.
 *
 * The field order is resolved through `formFieldsOrders`, so reordering alone
 * changes the snapshot (and therefore the draft hash).
 */
export function buildFormVersionSnapshot(
  form: Form,
  formFields: FormField[],
): FormVersionSnapshot {
  const {
    isPublished: _isPublished,
    publishedAt: _publishedAt,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    ...formSettings
  } = form;

  const fieldsById = new Map(formFields.map((field) => [field.id, field]));
  const orderedFields: FormField[] = [];
  const seenFieldIds = new Set<string>();

  for (const fieldId of getSafeFormFieldsOrders(form, formFields)) {
    const field = fieldsById.get(fieldId);
    if (!field || seenFieldIds.has(field.id)) {
      continue;
    }
    orderedFields.push(field);
    seenFieldIds.add(field.id);
  }

  // Keep a field that is not in `formFieldsOrders` instead of silently
  // dropping it from the published version.
  for (const field of formFields) {
    if (!seenFieldIds.has(field.id)) {
      orderedFields.push(field);
      seenFieldIds.add(field.id);
    }
  }

  return {
    form: {
      ...formSettings,
      formFieldsOrders: orderedFields.map((field) => field.id),
    },
    formFields: orderedFields,
  };
}
