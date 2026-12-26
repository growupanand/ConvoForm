import type { LLMAnalyticsMetadata } from "@convoform/analytics";
import {
  type LanguageCode,
  findHiddenFieldPlaceholders,
  getLanguageInfo,
  getLanguageName,
} from "@convoform/db/src/schema";
import type { EdgeTracer } from "@convoform/tracing";
import { type LanguageModel, generateObject } from "ai";
import { z } from "zod/v4";
import { type AiCallOptions, runWithFallback } from "../byok/withFallback";

export const TRANSLATE_FORM_CONTENT_MAX_STRINGS = 150;
export const TRANSLATE_FORM_CONTENT_MAX_CHARACTERS = 15_000;

export type TranslateFormContentContext =
  | "button"
  | "heading"
  | "question"
  | "description"
  | "placeholder"
  | "option"
  | "label"
  | "message";

export interface TranslateFormContentString {
  /** Stable translation path, e.g. `fields.<id>.fieldName`. */
  key: string;
  text: string;
  context: TranslateFormContentContext;
  /** Maximum output length for this string, mirroring the source schema. */
  maxLength?: number;
}

export interface TranslateFormContentParams extends AiCallOptions {
  sourceLanguage: LanguageCode;
  targetLanguage: LanguageCode;
  strings: TranslateFormContentString[];
  metadata?: LLMAnalyticsMetadata;
  model?: LanguageModel;
  tracer?: EdgeTracer;
}

export const translateFormContentOutputSchema = z.object({
  translations: z.array(
    z.object({
      key: z.string().min(1),
      text: z.string().min(1),
    }),
  ),
});

export type TranslateFormContentOutput = z.infer<
  typeof translateFormContentOutputSchema
>;

/**
 * Translates owner-authored form content in one call. The caller verifies the
 * returned key set and lengths; this action retries once on a malformed output.
 */
export async function translateFormContent(params: TranslateFormContentParams) {
  const { tracer } = params;
  const context = {
    ...(params.metadata || {}),
    actionType: "translateFormContent",
  } as const;

  const run = async (attempt: number) => {
    const result = await runWithFallback(
      {
        useCase: "background",
        byok: params.byok,
        metadata: context,
        onByokFailure: params.onByokFailure,
        onModelAttempt: params.onModelAttempt,
      },
      ({ model }, limits) =>
        generateObject({
          model: params.model || model,
          temperature: 0.2,
          system: getTranslateFormContentSystemPrompt(params),
          prompt: buildTranslateFormContentPrompt(params),
          schema: translateFormContentOutputSchema,
          maxOutputTokens: 8000,
          maxRetries: 1,
          ...limits,
        }),
    );

    const problem = findTranslationOutputProblem(
      params.strings,
      result.object.translations,
    );

    if (problem) {
      if (attempt === 0) {
        throw new TranslationOutputMismatchError(problem);
      }
      throw new Error(`AI translation was invalid: ${problem}`);
    }

    return result;
  };

  const span = tracer?.startSpan("ai.translateFormContent", {
    source_language: params.sourceLanguage,
    target_language: params.targetLanguage,
    string_count: params.strings.length,
  });

  try {
    let result: Awaited<ReturnType<typeof run>>;
    try {
      result = await run(0);
    } catch (error) {
      if (!(error instanceof TranslationOutputMismatchError)) {
        throw error;
      }
      result = await run(1);
    }

    span?.setAttribute("string_count", result.object.translations.length);
    if (result.usage) {
      span?.setAttributes({
        input_tokens: result.usage.inputTokens || 0,
        output_tokens: result.usage.outputTokens || 0,
        total_tokens:
          (result.usage.inputTokens || 0) + (result.usage.outputTokens || 0),
      });
    }
    span?.end();
    return result;
  } catch (error) {
    span?.setStatus(
      "error",
      error instanceof Error ? error.message : String(error),
    );
    span?.end();
    throw error;
  }
}

class TranslationOutputMismatchError extends Error {
  constructor(problem: string) {
    super(problem);
    this.name = "TranslationOutputMismatchError";
  }
}

export function findTranslationOutputProblem(
  input: readonly TranslateFormContentString[],
  output: readonly { key: string; text: string }[],
): string | null {
  if (output.length !== input.length) {
    return `Expected ${input.length} translations, received ${output.length}`;
  }

  const expected = new Map(input.map((string) => [string.key, string]));
  const seen = new Set<string>();

  for (const translation of output) {
    if (seen.has(translation.key)) {
      return `Duplicate translation key: ${translation.key}`;
    }
    seen.add(translation.key);

    const source = expected.get(translation.key);
    if (!source) {
      return `Unknown translation key: ${translation.key}`;
    }

    if (!translation.text.trim()) {
      return `Empty translation for: ${translation.key}`;
    }

    if (
      getPlaceholderSignature(source.text) !==
      getPlaceholderSignature(translation.text)
    ) {
      return `Translation for ${translation.key} changed its {{name}} placeholders`;
    }

    if (
      source.maxLength !== undefined &&
      translation.text.length > source.maxLength
    ) {
      return `Translation for ${translation.key} exceeds ${source.maxLength} characters`;
    }
  }

  for (const key of expected.keys()) {
    if (!seen.has(key)) {
      return `Missing translation key: ${key}`;
    }
  }

  return null;
}

/**
 * Placeholders may move within a translated sentence, so compare them without
 * order. Fallback text is translated, but it cannot be added or dropped.
 */
function getPlaceholderSignature(text: string): string {
  return findHiddenFieldPlaceholders(text)
    .map(({ name, fallback }) => (fallback ? `${name}|` : name))
    .sort()
    .join(",");
}

export function getTranslateFormContentSystemPrompt(
  params: Pick<TranslateFormContentParams, "sourceLanguage" | "targetLanguage">,
): string {
  const target = getLanguageInfo(params.targetLanguage);
  const source = getLanguageInfo(params.sourceLanguage);
  const targetName = target?.name ?? getLanguageName(params.targetLanguage);
  const scriptHint =
    params.targetLanguage === "hi"
      ? " Write in Devanagari script, in natural conversational Hindi."
      : "";

  return `You are an expert translator for online forms.

Translate the source strings from ${source?.name ?? params.sourceLanguage} to ${targetName}.${scriptHint}

### RULES
- Translate meaning, not words. Keep the tone natural and conversational.
- Keep placeholders such as {name}, numbers, dates, URLs, emails, brand names and product names unchanged.
- Keep every {{name}} placeholder: copy the braces and the name exactly, never translate the name, and move it only where the sentence needs it. In {{name|fallback}}, translate only the fallback text after the |.
- Keep line breaks exactly where they are.
- Keep option labels short, like the source.
- Do not add, remove or explain anything. Return only the translations.
- Use the same level of formality throughout.
- The \`context\` field says how the string is used (button, heading, question, description, placeholder, option, label, message); translate it so it fits that use.`;
}

export function buildTranslateFormContentPrompt(
  params: Pick<TranslateFormContentParams, "strings">,
): string {
  const payload = params.strings.map((string) => ({
    key: string.key,
    text: string.text,
    context: string.context,
  }));

  return `Translate every string below. Return exactly one translation for every key, with no extra keys.

${JSON.stringify({ strings: payload }, null, 2)}`;
}
