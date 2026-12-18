import { hashSourceText } from "@convoform/db/src/schema/forms/translations";

export type FieldQuestionPreviewKeyInput = {
  fieldId: string;
  language: string;
  overview: string;
  tone?: unknown;
  fieldName: string;
  fieldDescription: string;
  fieldConfiguration: unknown;
  translations: unknown;
  position: number;
};

function stableStringify(value: unknown): string {
  if (value === null || value === undefined) {
    return JSON.stringify(value) ?? "null";
  }
  if (value instanceof Date) {
    return JSON.stringify(value.toISOString());
  }
  if (typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((entry) => stableStringify(entry)).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, entryValue]) => entryValue !== undefined)
    .sort(([leftKey], [rightKey]) => leftKey.localeCompare(rightKey))
    .map(
      ([key, entryValue]) =>
        `${JSON.stringify(key)}:${stableStringify(entryValue)}`,
    );
  return `{${entries.join(",")}}`;
}

/**
 * Cache key for a per-field AI question preview: field id + language plus a
 * hash of everything that changes the wording (overview, field content,
 * configuration, translations and position).
 */
export function buildFieldQuestionPreviewKey(
  input: FieldQuestionPreviewKeyInput,
): string {
  const contentHash = hashSourceText(
    stableStringify({
      overview: input.overview,
      tone: input.tone,
      fieldName: input.fieldName,
      fieldDescription: input.fieldDescription,
      fieldConfiguration: input.fieldConfiguration,
      translations: input.translations,
      position: input.position,
    }),
  );

  return `${input.fieldId}:${input.language}:${contentHash}`;
}

const fieldQuestionPreviewCache = new Map<string, string>();
const MAX_CACHE_ENTRIES = 200;

export function getCachedFieldQuestion(key: string): string | undefined {
  return fieldQuestionPreviewCache.get(key);
}

export function setCachedFieldQuestion(key: string, question: string): void {
  if (fieldQuestionPreviewCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = fieldQuestionPreviewCache.keys().next().value;
    if (oldestKey !== undefined) {
      fieldQuestionPreviewCache.delete(oldestKey);
    }
  }
  fieldQuestionPreviewCache.set(key, question);
}

export function clearFieldQuestionPreviewCache(): void {
  fieldQuestionPreviewCache.clear();
}
