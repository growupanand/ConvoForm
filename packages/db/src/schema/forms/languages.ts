import { z } from "zod/v4";

/**
 * The small set of languages a form can be offered in.
 *
 * Adding a language is a registry line here plus a viewer dictionary file
 * (`packages/common/src/i18n/viewer/<code>.json`) and, when needed, a font.
 * Keep this module free of React and AI imports: the db, api, ai and web
 * packages all read it.
 */
export const SUPPORTED_LANGUAGES = [
  {
    code: "en",
    name: "English",
    nativeName: "English",
    dir: "ltr",
    dateLocale: "en-US",
  },
  {
    code: "hi",
    name: "Hindi",
    nativeName: "हिन्दी",
    dir: "ltr",
    dateLocale: "hi-IN",
  },
] as const;

export type LanguageCode = (typeof SUPPORTED_LANGUAGES)[number]["code"];
export type LanguageDirection = (typeof SUPPORTED_LANGUAGES)[number]["dir"];

export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

const languageCodes = SUPPORTED_LANGUAGES.map((language) => language.code) as [
  LanguageCode,
  ...LanguageCode[],
];

export const languageCodeSchema = z.enum(languageCodes);
export const languageCodeListSchema = z.array(languageCodeSchema);

export const DEFAULT_LANGUAGE: LanguageCode = "en";

export function getLanguageInfo(
  code: string | null | undefined,
): SupportedLanguage | undefined {
  if (!code) return undefined;
  return SUPPORTED_LANGUAGES.find((language) => language.code === code);
}

export function isLanguageCode(value: unknown): value is LanguageCode {
  return (
    typeof value === "string" &&
    SUPPORTED_LANGUAGES.some((language) => language.code === value)
  );
}

/**
 * Normalize a BCP-47-ish tag to a supported language.
 * `hi-IN` -> `hi`, `HI` -> `hi`, `fr` -> null.
 */
export function normalizeLanguageCode(
  input: string | null | undefined,
): LanguageCode | null {
  if (!input) return null;
  const base = input.trim().toLowerCase().split(/[-_]/)[0];
  return isLanguageCode(base) ? base : null;
}

type AcceptLanguageEntry = {
  code: LanguageCode;
  quality: number;
  specificity: number;
};

/**
 * Pick the best supported language from an `Accept-Language` header.
 * Region tags fall back to their base language and `q=0` entries are ignored.
 */
export function matchAcceptLanguage(
  header: string | null | undefined,
  allowed: readonly LanguageCode[],
): LanguageCode | null {
  if (!header || allowed.length === 0) return null;

  const allowedSet = new Set(allowed);
  const candidates: AcceptLanguageEntry[] = [];

  header.split(",").forEach((entry) => {
    const [rawTag, ...parameters] = entry.trim().split(";");
    const tag = rawTag?.trim().toLowerCase();
    if (!tag || tag === "*") return;

    let quality = 1;
    for (const parameter of parameters) {
      const [name, value] = parameter.trim().split("=");
      if (name?.toLowerCase() === "q") {
        const parsed = Number.parseFloat(value ?? "");
        quality = Number.isFinite(parsed) ? parsed : 1;
      }
    }

    if (quality <= 0) return;

    const [base] = tag.split("-");
    const normalized = normalizeLanguageCode(base);
    if (!normalized || !allowedSet.has(normalized)) return;

    candidates.push({
      code: normalized,
      quality,
      // Prefer an exact match over a region fallback when q-values tie.
      specificity: tag === normalized ? 1 : 0,
    });
  });

  candidates.sort(
    (left, right) =>
      right.quality - left.quality || right.specificity - left.specificity,
  );

  return candidates[0]?.code ?? null;
}

export function getLanguageName(code: LanguageCode): string {
  return getLanguageInfo(code)?.name ?? code;
}

export function getLanguageNativeName(code: LanguageCode): string {
  return getLanguageInfo(code)?.nativeName ?? code;
}

export function getLanguageDateLocale(code: LanguageCode): string {
  return getLanguageInfo(code)?.dateLocale ?? code;
}

/** All languages a respondent may choose for the form, default first. */
export function getFormLanguages(form: {
  defaultLanguage?: string | null;
  enabledLanguages?: readonly string[] | null;
}): LanguageCode[] {
  const defaultLanguage = isLanguageCode(form.defaultLanguage)
    ? form.defaultLanguage
    : DEFAULT_LANGUAGE;

  const additional = (form.enabledLanguages ?? []).filter(
    (code): code is LanguageCode =>
      isLanguageCode(code) && code !== defaultLanguage,
  );

  return [defaultLanguage, ...new Set(additional)];
}
