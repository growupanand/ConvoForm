import type { FormField } from "@convoform/db/src/schema";

export type SampleQuestionField = Pick<
  FormField,
  "fieldName" | "fieldDescription"
>;

/**
 * Build the local question text used by the editor's design preview.
 *
 * The real question is written by the AI, so the design preview only needs a
 * stable, representative string for the current draft field.
 */
export function buildSampleQuestion(field: SampleQuestionField): string {
  const description = field.fieldDescription?.trim();
  if (description) {
    return description;
  }

  const fieldName = field.fieldName?.trim() || "answer";
  return `What's your ${fieldName}?`;
}
