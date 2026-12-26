import type { FieldConfiguration } from "@convoform/db/src/schema";

/**
 * One entry of `formFieldResponses` as it is really stored. The schema type
 * describes new rows. The oldest ones have no field id or field type, and hold
 * answers as raw JSON values such as numbers.
 */
export type StoredResponse = {
  id?: string;
  fieldName: string;
  fieldValue?: unknown;
  fieldConfiguration?: FieldConfiguration | null;
};

export type NormalizedResponse = {
  id?: string;
  fieldName: string;
  /** Null when the question was not answered. */
  answer: string | null;
  configuration: FieldConfiguration;
};

export function normalizeResponse(
  response: StoredResponse,
): NormalizedResponse {
  return {
    id: response.id,
    fieldName: response.fieldName,
    answer: getAnswerText(response.fieldValue),
    configuration: response.fieldConfiguration ?? {
      inputType: "text",
      inputConfiguration: {},
    },
  };
}

function getAnswerText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value.trim() ? value : null;
  if (Array.isArray(value)) {
    const texts = value.map(getAnswerText).filter((text) => text !== null);
    // The same way picks from a multiple choice question are stored today.
    return texts.length > 0 ? texts.join(", ") : null;
  }
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}
