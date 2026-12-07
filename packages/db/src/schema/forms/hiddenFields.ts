import { z } from "zod/v4";

/** Hard cap on how many URL parameters a single form can capture. */
export const MAX_HIDDEN_FIELDS = 20;

export const MAX_HIDDEN_FIELD_NAME_LENGTH = 50;

/**
 * Hidden field names are used as URL parameter names, so keep them to a small,
 * predictable character set. Values are normalized to lowercase so a form
 * cannot declare both `advisor_code` and `Advisor_Code`.
 */
export const hiddenFieldNameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Enter a hidden field name")
  .max(
    MAX_HIDDEN_FIELD_NAME_LENGTH,
    `Keep hidden field names under ${MAX_HIDDEN_FIELD_NAME_LENGTH} characters`,
  )
  .regex(
    /^[a-z0-9_]+$/,
    "Use lowercase letters, numbers and underscores only, e.g. advisor_code",
  );

export const hiddenFieldsSchema = z
  .array(hiddenFieldNameSchema)
  .max(
    MAX_HIDDEN_FIELDS,
    `A form can have at most ${MAX_HIDDEN_FIELDS} hidden fields`,
  )
  .refine(
    (names) => new Set(names).size === names.length,
    "Hidden field names must be unique",
  );

/** Normalizes a spreadsheet header into a comparable hidden field name. */
export function normalizeHiddenFieldName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}
