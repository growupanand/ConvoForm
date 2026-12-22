import { createHash } from "node:crypto";

import {
  isDefaultFormDesignTheme,
  resolveFormDesignTheme,
} from "../formDesigns/theme";
import { DEFAULT_LANGUAGE } from "../forms/languages";
import { getEffectiveFormTone } from "../forms/tone";
import {
  type FormDesignSnapshot,
  type FormVersionSnapshot,
  type StoredFormDesignSnapshot,
  normalizeFormDesignSnapshots,
} from "./snapshot";

/**
 * Recursively sort object keys and normalize Dates so the same content always
 * serializes to the same string, regardless of property insertion order.
 */
export function canonicalizeForHash(value: unknown): unknown {
  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Array.isArray(value)) {
    return value.map(canonicalizeForHash);
  }

  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const normalized: Record<string, unknown> = {};

    for (const key of Object.keys(record).sort()) {
      const child = record[key];
      if (child !== undefined) {
        normalized[key] = canonicalizeForHash(child);
      }
    }

    return normalized;
  }

  return value;
}

export function stableStringify(value: unknown): string {
  return JSON.stringify(canonicalizeForHash(value));
}

/**
 * Tone and language settings were added after form versioning shipped. A form
 * that has never used them must hash exactly as it did before, so existing
 * forms do not flip to "Unpublished changes" after the migration. Only
 * non-default values participate in the hash.
 */
function normalizeFormSettingsForHash(form: FormVersionSnapshot["form"]) {
  const { defaultLanguage, enabledLanguages, translations, tone, ...rest } =
    form;

  const hasTranslations = Object.values(translations ?? {}).some(
    (block) =>
      block != null &&
      (Object.keys(block.form ?? {}).length > 0 ||
        Object.keys(block.fields ?? {}).length > 0 ||
        Object.keys(block.sources ?? {}).length > 0),
  );

  const effectiveTone = getEffectiveFormTone(tone);

  return {
    ...rest,
    ...(defaultLanguage && defaultLanguage !== DEFAULT_LANGUAGE
      ? { defaultLanguage }
      : {}),
    ...(enabledLanguages && enabledLanguages.length > 0
      ? { enabledLanguages }
      : {}),
    ...(hasTranslations ? { translations } : {}),
    ...(effectiveTone ? { tone: effectiveTone } : {}),
  };
}

function normalizeFormDesignThemeForHash(theme: FormDesignSnapshot["theme"]) {
  if (theme == null) {
    return undefined;
  }

  const resolved = resolveFormDesignTheme(theme);
  // `presetId` and `brandColor` are editor bookkeeping, not rendered design.
  // Leaving them out means reverting a color edit reads as clean even after
  // a preset highlight or brand-mode input changed.
  const rendered = {
    buttonColor: resolved.buttonColor,
    buttonTextColor: resolved.buttonTextColor,
    accentColor: resolved.accentColor,
    cornerRadius: resolved.cornerRadius,
    ...(resolved.fontSize !== "medium" ? { fontSize: resolved.fontSize } : {}),
  };

  if (isDefaultFormDesignTheme(rendered)) {
    return undefined;
  }

  return rendered;
}

function normalizeFormDesignsForHash(
  designs: readonly StoredFormDesignSnapshot[],
): unknown[] {
  return normalizeFormDesignSnapshots(designs).map((design) => {
    const theme = normalizeFormDesignThemeForHash(design.theme);
    return {
      screenType: design.screenType,
      backgroundColor: design.backgroundColor,
      fontColor: design.fontColor,
      ...(theme !== undefined ? { theme } : {}),
    };
  });
}

export function hashFormVersionSnapshot(snapshot: FormVersionSnapshot): string {
  // Field timestamps are bookkeeping, not content. Leave them out of the hash
  // so a timezone change or a metadata touch cannot mark a draft dirty.
  const content = {
    form: normalizeFormSettingsForHash(snapshot.form),
    formFields: snapshot.formFields.map(
      ({ createdAt: _createdAt, updatedAt: _updatedAt, ...field }) => field,
    ),
    ...(snapshot.formDesigns !== undefined
      ? { formDesigns: normalizeFormDesignsForHash(snapshot.formDesigns) }
      : {}),
  };

  return createHash("sha256").update(stableStringify(content)).digest("hex");
}
