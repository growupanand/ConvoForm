import en from "./viewer/en.json";
import hi from "./viewer/hi.json";

/**
 * Form-viewer UI dictionary. Only the respondent-facing form viewer uses this;
 * the admin dashboard, docs and marketing site are not localized.
 *
 * Keys are flat and dotted. `{name}` placeholders are interpolated by `t`.
 * Plurals use separate `.one` / `.other` keys selected with
 * `Intl.PluralRules(language)`.
 */
export const VIEWER_MESSAGES = {
  en,
  hi,
} as const;

export type ViewerLanguage = keyof typeof VIEWER_MESSAGES;
export type ViewerMessageKey = keyof typeof en;
export type TranslationParams = Record<string, string | number>;

export const VIEWER_MESSAGE_KEYS = Object.keys(en) as ViewerMessageKey[];

export function isViewerLanguage(
  language: string | null | undefined,
): language is ViewerLanguage {
  return language === "en" || language === "hi";
}

function interpolate(template: string, params?: TranslationParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = params[name];
    return value === undefined ? match : String(value);
  });
}

function lookup(
  messages: Record<string, string>,
  key: string,
): string | undefined {
  return messages[key];
}

export type ViewerTranslator = {
  language: ViewerLanguage;
  t: (key: ViewerMessageKey, params?: TranslationParams) => string;
  /**
   * Pick `<base>.one` / `<base>.other` (or any other Intl plural category)
   * and interpolate `{count}`. Unknown categories fall back to `.other`.
   */
  tPlural: (
    baseKey: string,
    count: number,
    params?: TranslationParams,
  ) => string;
};

export function createTranslator(language: string): ViewerTranslator {
  const resolvedLanguage: ViewerLanguage = isViewerLanguage(language)
    ? language
    : "en";
  const messages: Record<string, string> = VIEWER_MESSAGES[resolvedLanguage];
  const fallbackMessages: Record<string, string> = en;
  const pluralRules = new Intl.PluralRules(resolvedLanguage);

  const t = (key: ViewerMessageKey, params?: TranslationParams) => {
    const template =
      lookup(messages, key) ?? lookup(fallbackMessages, key) ?? key;
    return interpolate(template, params);
  };

  const tPlural = (
    baseKey: string,
    count: number,
    params?: TranslationParams,
  ) => {
    const category = pluralRules.select(count);
    const withParams = { count, ...params };
    const candidates = [`${baseKey}.${category}`, `${baseKey}.other`, baseKey];

    for (const candidate of candidates) {
      const template =
        lookup(messages, candidate) ?? lookup(fallbackMessages, candidate);
      if (template !== undefined) {
        return interpolate(template, withParams);
      }
    }

    return baseKey;
  };

  return { language: resolvedLanguage, t, tPlural };
}
