import type { ResolvedFormText } from "./translations";

/**
 * Hidden field placeholders let one form read differently per share link.
 * `{{city}}` is replaced by the link's `city` value, and `{{city|there}}`
 * shows "there" when the link has none.
 */

/** Any brace-free text is matched as a name, so typos never reach respondents. */
const PLACEHOLDER_PATTERN = /\{\{([^{}|]*)(?:\|([^{}]*))?\}\}/g;

/** Braces of a placeholder that was never opened or closed properly. */
const STRAY_BRACES_PATTERN = /\{\{|\}\}/g;

export type HiddenFieldPlaceholder = {
  /** Normalized like declared hidden field names: trimmed and lowercase. */
  name: string;
  /** Text after `|`, or undefined when no fallback is written. */
  fallback: string | undefined;
  start: number;
  end: number;
};

export function findHiddenFieldPlaceholders(
  text: string,
): HiddenFieldPlaceholder[] {
  return Array.from(text.matchAll(PLACEHOLDER_PATTERN), (match) => ({
    name: (match[1] ?? "").trim().toLowerCase(),
    fallback: match[2]?.trim(),
    start: match.index,
    end: match.index + match[0].length,
  }));
}

/**
 * The first placeholder that is opened but never closed, e.g. `{{city` in
 * "Hi {{city, welcome", so the editor can point it out.
 */
export function findUnfinishedPlaceholder(text: string): string | null {
  const match = /\{\{\s*[^\s{}|]*/.exec(text.replace(PLACEHOLDER_PATTERN, " "));
  return match?.[0].replace(/\s+/g, "") ?? null;
}

/**
 * Replaces placeholders with plain-text values. Undeclared names never read a
 * value; like a missing value they show their fallback, or nothing. Values are
 * inserted in one pass, so a value containing `{{…}}` is not expanded again.
 * Stray double braces in the written text are dropped: respondents never see
 * them, even when a placeholder is left unfinished.
 */
export function fillHiddenFieldPlaceholders(
  text: string,
  declaredHiddenFields: readonly string[] | null | undefined,
  values: Readonly<Record<string, string>> | null | undefined,
): string {
  let result = "";
  let position = 0;
  const readText = (start: number, end?: number) =>
    text.slice(start, end).replace(STRAY_BRACES_PATTERN, "");

  for (const placeholder of findHiddenFieldPlaceholders(text)) {
    const { name } = placeholder;
    const value =
      declaredHiddenFields?.includes(name) && Object.hasOwn(values ?? {}, name)
        ? values?.[name]
        : undefined;
    result += readText(position, placeholder.start);
    result += value || placeholder.fallback || "";
    position = placeholder.end;
  }

  return result + readText(position);
}

/**
 * Fills placeholders in the welcome and end screen text. End screen strings
 * that end up blank become null so callers use their default copy.
 */
export function personalizeFormText(
  formText: ResolvedFormText,
  declaredHiddenFields: readonly string[] | null | undefined,
  values: Readonly<Record<string, string>> | null | undefined,
): ResolvedFormText {
  const fill = (text: string) =>
    fillHiddenFieldPlaceholders(text, declaredHiddenFields, values);
  const fillOptional = (text: string | null) => {
    const filled = fill(text ?? "");
    return filled.trim() ? filled : null;
  };

  return {
    ...formText,
    welcomeScreenTitle: fill(formText.welcomeScreenTitle),
    welcomeScreenMessage: fill(formText.welcomeScreenMessage),
    welcomeScreenCTALabel: fill(formText.welcomeScreenCTALabel),
    customEndScreenMessage: fillOptional(formText.customEndScreenMessage),
    endScreenCTALabel: fillOptional(formText.endScreenCTALabel),
  };
}

/** Example values for editor previews, e.g. `advisor_code` → "Sample advisor code". */
export function getSampleHiddenFieldValues(
  hiddenFields: readonly string[] | null | undefined,
): Record<string, string> {
  return Object.fromEntries(
    (hiddenFields ?? []).map((name) => [
      name,
      `Sample ${name.replace(/_+/g, " ").trim()}`.trim(),
    ]),
  );
}
