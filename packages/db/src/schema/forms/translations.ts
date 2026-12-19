import { z } from "zod/v4";

import type { FieldConfiguration } from "../formFields/validation";
import {
  DEFAULT_LANGUAGE,
  type LanguageCode,
  getFormLanguages,
  languageCodeSchema,
} from "./languages";

/**
 * Per-language translations of the owner-authored form content.
 *
 * Translations live on the form (one JSON column) rather than on each field:
 * the conversation engine receives the form snapshot, not the live field rows,
 * and a single column keeps publishing/versioning to one value.
 *
 * Every translation is stored with a hash of the default-language source text
 * it was made from. Editing the source later makes the translation "outdated"
 * without storing any extra state; the comparison is computed on read.
 */

export const FORM_TRANSLATION_KEYS = [
  "welcomeScreenTitle",
  "welcomeScreenMessage",
  "welcomeScreenCTALabel",
  "customEndScreenMessage",
  "endScreenCTALabel",
  "organizationName",
] as const;

export type FormTranslationKey = (typeof FORM_TRANSLATION_KEYS)[number];

const formContentTranslationSchema = z
  .object({
    welcomeScreenTitle: z.string().trim().min(1).max(300).optional(),
    welcomeScreenMessage: z.string().trim().min(1).max(2000).optional(),
    welcomeScreenCTALabel: z.string().trim().min(1).max(100).optional(),
    customEndScreenMessage: z.string().trim().min(1).max(2000).optional(),
    endScreenCTALabel: z.string().trim().min(1).max(100).optional(),
    organizationName: z.string().trim().min(1).max(200).optional(),
  })
  .partial();

const fieldContentTranslationSchema = z
  .object({
    fieldName: z.string().trim().min(1).max(500).optional(),
    fieldDescription: z.string().trim().min(1).max(2000).optional(),
    placeholder: z.string().trim().min(1).max(500).optional(),
    lowLabel: z.string().trim().min(1).max(100).optional(),
    highLabel: z.string().trim().min(1).max(100).optional(),
    prefix: z.string().trim().min(1).max(100).optional(),
    suffix: z.string().trim().min(1).max(100).optional(),
    helpText: z.string().trim().min(1).max(2000).optional(),
    /** Option key (`option.id ?? option.value`) to translated label. */
    options: z
      .record(z.string().min(1).max(200), z.string().trim().min(1).max(100))
      .optional(),
    /** Default child field name to translated display label. */
    childFields: z
      .record(z.string().min(1).max(100), z.string().trim().min(1).max(100))
      .optional(),
  })
  .partial();

export const formLanguageTranslationSchema = z.object({
  form: formContentTranslationSchema.default({}),
  fields: z
    .record(z.string().min(1), fieldContentTranslationSchema)
    .default({}),
  /** Translation path to FNV-1a hash of the source text at translation time. */
  sources: z
    .record(z.string().min(1).max(500), z.string().min(1).max(64))
    .default({}),
});

export type FormLanguageTranslation = z.infer<
  typeof formLanguageTranslationSchema
>;

export const formTranslationsSchema = z.partialRecord(
  languageCodeSchema,
  formLanguageTranslationSchema,
);

export type FormTranslations = z.infer<typeof formTranslationsSchema>;

export const EMPTY_FORM_TRANSLATIONS: FormTranslations = {};

// ---------------------------------------------------------------------------
// Structural types used by the pure helpers (no form package imports)
// ---------------------------------------------------------------------------

export type TranslationForm = {
  defaultLanguage?: string | null;
  enabledLanguages?: readonly string[] | null;
  showCustomEndScreenMessage?: boolean;
  showOrganizationName?: boolean;
  welcomeScreenTitle: string;
  welcomeScreenMessage: string;
  welcomeScreenCTALabel: string;
  customEndScreenMessage?: string | null;
  endScreenCTALabel?: string | null;
  organizationName?: string | null;
  translations?: FormTranslations | null;
};

export type TranslationField = {
  id: string;
  fieldName: string;
  fieldDescription: string;
  fieldConfiguration: FieldConfiguration;
};

export type ChoiceOptionLike = {
  id?: string | null;
  value: string;
  isOther?: boolean;
};

export function getOptionKey(option: ChoiceOptionLike): string {
  return option.id?.trim() || option.value;
}

export function createEmptyLanguageTranslation(): FormLanguageTranslation {
  return { form: {}, fields: {}, sources: {} };
}

// ---------------------------------------------------------------------------
// Source hashing / resolution
// ---------------------------------------------------------------------------

/**
 * Small synchronous non-cryptographic string hash (FNV-1a, hex).
 * Runs in the browser and on the server; do not replace with `crypto.subtle`.
 */
export function hashSourceText(text: string): string {
  let hash = 0x811c9dc5;
  for (const character of text) {
    const codePoint = character.codePointAt(0) ?? 0;
    hash ^= codePoint;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

function getLanguageBlock(
  form: Pick<TranslationForm, "translations">,
  language: LanguageCode,
): FormLanguageTranslation | undefined {
  return form.translations?.[language];
}

function translatedValue(
  translated: string | undefined,
  fallback: string | null | undefined,
): string | null {
  if (typeof translated === "string" && translated.trim().length > 0) {
    return translated;
  }
  return fallback ?? null;
}

export type ResolvedFormText = {
  welcomeScreenTitle: string;
  welcomeScreenMessage: string;
  welcomeScreenCTALabel: string;
  customEndScreenMessage: string | null;
  endScreenCTALabel: string | null;
  organizationName: string | null;
};

/**
 * Resolve owner-authored form strings for a language, per string.
 * Missing or empty translations fall back to the default-language text.
 */
export function resolveFormText(
  form: TranslationForm,
  language: LanguageCode,
): ResolvedFormText {
  const defaultLanguage = (form.defaultLanguage ??
    DEFAULT_LANGUAGE) as LanguageCode;

  if (language === defaultLanguage) {
    return {
      welcomeScreenTitle: form.welcomeScreenTitle,
      welcomeScreenMessage: form.welcomeScreenMessage,
      welcomeScreenCTALabel: form.welcomeScreenCTALabel,
      customEndScreenMessage: form.customEndScreenMessage ?? null,
      endScreenCTALabel: form.endScreenCTALabel ?? null,
      organizationName: form.organizationName ?? null,
    };
  }

  const translated = getLanguageBlock(form, language)?.form;

  return {
    welcomeScreenTitle:
      translatedValue(
        translated?.welcomeScreenTitle,
        form.welcomeScreenTitle,
      ) ?? form.welcomeScreenTitle,
    welcomeScreenMessage:
      translatedValue(
        translated?.welcomeScreenMessage,
        form.welcomeScreenMessage,
      ) ?? form.welcomeScreenMessage,
    welcomeScreenCTALabel:
      translatedValue(
        translated?.welcomeScreenCTALabel,
        form.welcomeScreenCTALabel,
      ) ?? form.welcomeScreenCTALabel,
    customEndScreenMessage: translatedValue(
      translated?.customEndScreenMessage,
      form.customEndScreenMessage,
    ),
    endScreenCTALabel: translatedValue(
      translated?.endScreenCTALabel,
      form.endScreenCTALabel,
    ),
    organizationName: translatedValue(
      translated?.organizationName,
      form.organizationName,
    ),
  };
}

export type ResolvedFieldText = {
  fieldName: string;
  fieldDescription: string;
  placeholder?: string;
  lowLabel?: string;
  highLabel?: string;
  prefix?: string;
  suffix?: string;
  helpText?: string;
  /** Option key to displayed label. Empty for non-choice fields. */
  options: Record<string, string>;
  /** Default child field name to displayed label. Empty for other fields. */
  childFields: Record<string, string>;
};

/**
 * Resolve a field's respondent-visible strings for a language.
 * Only display text is translated; stored answers stay in the default language.
 */
export function resolveFieldText(
  form: TranslationForm,
  language: LanguageCode,
  field: TranslationField,
): ResolvedFieldText {
  const defaultLanguage = (form.defaultLanguage ??
    DEFAULT_LANGUAGE) as LanguageCode;
  const config = field.fieldConfiguration;

  const source = {
    fieldName: field.fieldName,
    fieldDescription: field.fieldDescription,
    placeholder:
      config.inputType === "text"
        ? config.inputConfiguration.placeholder
        : config.inputType === "number"
          ? config.inputConfiguration.placeholder
          : config.inputType === "multipleChoice" &&
              config.inputConfiguration.options.some((option) => option.isOther)
            ? config.inputConfiguration.otherPlaceholder
            : undefined,
    lowLabel:
      config.inputType === "rating"
        ? config.inputConfiguration.lowLabel
        : undefined,
    highLabel:
      config.inputType === "rating"
        ? config.inputConfiguration.highLabel
        : undefined,
    prefix:
      config.inputType === "number"
        ? config.inputConfiguration.prefix
        : undefined,
    suffix:
      config.inputType === "number"
        ? config.inputConfiguration.suffix
        : undefined,
    helpText:
      config.inputType === "fileUpload" ||
      config.inputType === "video" ||
      config.inputType === "photo"
        ? config.inputConfiguration.helpText
        : undefined,
    options:
      config.inputType === "multipleChoice"
        ? Object.fromEntries(
            config.inputConfiguration.options.map((option) => [
              getOptionKey(option),
              option.value,
            ]),
          )
        : {},
    childFields:
      config.inputType === "repeatableGroup"
        ? Object.fromEntries(
            config.inputConfiguration.childFields.map((childField) => [
              childField.name,
              childField.name,
            ]),
          )
        : {},
  };

  if (language === defaultLanguage) {
    return source;
  }

  const translated = getLanguageBlock(form, language)?.fields?.[field.id];

  if (!translated) {
    return source;
  }

  return {
    fieldName:
      translatedValue(translated.fieldName, field.fieldName) ?? field.fieldName,
    fieldDescription:
      translatedValue(translated.fieldDescription, field.fieldDescription) ??
      field.fieldDescription,
    placeholder:
      translatedValue(translated.placeholder, source.placeholder) ?? undefined,
    lowLabel:
      translatedValue(translated.lowLabel, source.lowLabel) ?? undefined,
    highLabel:
      translatedValue(translated.highLabel, source.highLabel) ?? undefined,
    prefix: translatedValue(translated.prefix, source.prefix) ?? undefined,
    suffix: translatedValue(translated.suffix, source.suffix) ?? undefined,
    helpText:
      translatedValue(translated.helpText, source.helpText) ?? undefined,
    options: Object.fromEntries(
      Object.entries(source.options).map(([key, value]) => [
        key,
        translatedValue(translated.options?.[key], value) ?? value,
      ]),
    ),
    childFields: Object.fromEntries(
      Object.entries(source.childFields).map(([key, value]) => [
        key,
        translatedValue(translated.childFields?.[key], value) ?? value,
      ]),
    ),
  };
}

// ---------------------------------------------------------------------------
// Translatable string inventory
// ---------------------------------------------------------------------------

export type TranslationContext =
  | "button"
  | "heading"
  | "question"
  | "description"
  | "placeholder"
  | "option"
  | "label"
  | "message";

type TranslationTarget =
  | { kind: "form"; key: FormTranslationKey }
  | { kind: "field"; fieldId: string; key: "fieldName" | "fieldDescription" }
  | {
      kind: "fieldConfig";
      fieldId: string;
      key:
        | "placeholder"
        | "lowLabel"
        | "highLabel"
        | "prefix"
        | "suffix"
        | "helpText";
    }
  | { kind: "option"; fieldId: string; optionKey: string }
  | { kind: "childField"; fieldId: string; childName: string };

export type TranslatableString = {
  path: string;
  text: string;
  context: TranslationContext;
  maxLength: number;
  target: TranslationTarget;
};

const FORM_TRANSLATION_CONTEXT: Record<FormTranslationKey, TranslationContext> =
  {
    welcomeScreenTitle: "heading",
    welcomeScreenMessage: "message",
    welcomeScreenCTALabel: "button",
    customEndScreenMessage: "message",
    endScreenCTALabel: "button",
    organizationName: "label",
  };

export function collectTranslatableStrings(
  form: TranslationForm,
  fields: readonly TranslationField[],
): TranslatableString[] {
  const strings: TranslatableString[] = [];

  const addForm = (key: FormTranslationKey, maxLength = 2000) => {
    const text = form[key];
    if (typeof text !== "string" || text.trim().length === 0) return;
    strings.push({
      path: `form.${key}`,
      text,
      context: FORM_TRANSLATION_CONTEXT[key],
      maxLength,
      target: { kind: "form", key },
    });
  };

  addForm("welcomeScreenTitle", 300);
  addForm("welcomeScreenMessage");
  addForm("welcomeScreenCTALabel", 100);

  if (form.showCustomEndScreenMessage) {
    addForm("customEndScreenMessage");
  }
  addForm("endScreenCTALabel", 100);
  if (form.showOrganizationName) {
    addForm("organizationName", 200);
  }

  for (const field of fields) {
    const prefix = `fields.${field.id}`;

    if (field.fieldName.trim()) {
      strings.push({
        path: `${prefix}.fieldName`,
        text: field.fieldName,
        context: "question",
        maxLength: 500,
        target: { kind: "field", fieldId: field.id, key: "fieldName" },
      });
    }

    if (field.fieldDescription.trim()) {
      strings.push({
        path: `${prefix}.fieldDescription`,
        text: field.fieldDescription,
        context: "description",
        maxLength: 2000,
        target: {
          kind: "field",
          fieldId: field.id,
          key: "fieldDescription",
        },
      });
    }

    const config = field.fieldConfiguration;

    if (config.inputType === "text") {
      addFieldConfig(
        field.id,
        "placeholder",
        config.inputConfiguration.placeholder,
        500,
      );
    }

    if (config.inputType === "number") {
      addFieldConfig(
        field.id,
        "placeholder",
        config.inputConfiguration.placeholder,
        100,
      );
      addFieldConfig(field.id, "prefix", config.inputConfiguration.prefix, 100);
      addFieldConfig(field.id, "suffix", config.inputConfiguration.suffix, 100);
    }

    if (config.inputType === "rating") {
      addFieldConfig(
        field.id,
        "lowLabel",
        config.inputConfiguration.lowLabel,
        100,
      );
      addFieldConfig(
        field.id,
        "highLabel",
        config.inputConfiguration.highLabel,
        100,
      );
    }

    if (
      config.inputType === "fileUpload" ||
      config.inputType === "video" ||
      config.inputType === "photo"
    ) {
      addFieldConfig(
        field.id,
        "helpText",
        config.inputConfiguration.helpText,
        2000,
      );
    }

    if (config.inputType === "multipleChoice") {
      if (config.inputConfiguration.options.some((option) => option.isOther)) {
        addFieldConfig(
          field.id,
          "placeholder",
          config.inputConfiguration.otherPlaceholder,
          500,
        );
      }

      for (const option of config.inputConfiguration.options) {
        if (!option.value.trim()) continue;
        strings.push({
          path: `${prefix}.options.${getOptionKey(option)}`,
          text: option.value,
          context: option.isOther ? "label" : "option",
          maxLength: 100,
          target: {
            kind: "option",
            fieldId: field.id,
            optionKey: getOptionKey(option),
          },
        });
      }
    }

    if (config.inputType === "repeatableGroup") {
      for (const childField of config.inputConfiguration.childFields) {
        if (!childField.name.trim()) continue;
        strings.push({
          path: `${prefix}.childFields.${childField.name}`,
          text: childField.name,
          context: "label",
          maxLength: 50,
          target: {
            kind: "childField",
            fieldId: field.id,
            childName: childField.name,
          },
        });
      }
    }
  }

  return strings;

  function addFieldConfig(
    fieldId: string,
    key:
      | "placeholder"
      | "lowLabel"
      | "highLabel"
      | "prefix"
      | "suffix"
      | "helpText",
    text: string | undefined,
    maxLength: number,
  ) {
    if (!text || text.trim().length === 0) return;
    strings.push({
      path: `fields.${fieldId}.${key}`,
      text,
      context: key === "helpText" ? "description" : "label",
      maxLength,
      target: { kind: "fieldConfig", fieldId, key },
    });
  }
}

// ---------------------------------------------------------------------------
// Editing / status / pruning
// ---------------------------------------------------------------------------

function setAtTarget(
  block: FormLanguageTranslation,
  target: TranslationTarget,
  value: string | null,
) {
  if (target.kind === "form") {
    if (value === null) {
      delete block.form[target.key];
    } else {
      block.form[target.key] = value;
    }
    return;
  }

  const fieldTranslation = block.fields[target.fieldId] ?? {};
  block.fields[target.fieldId] = fieldTranslation;

  if (target.kind === "field" || target.kind === "fieldConfig") {
    if (value === null) {
      delete fieldTranslation[target.key];
    } else {
      fieldTranslation[target.key] = value;
    }
    return;
  }

  if (target.kind === "option") {
    const options = { ...(fieldTranslation.options ?? {}) };
    if (value === null) {
      delete options[target.optionKey];
    } else {
      options[target.optionKey] = value;
    }
    fieldTranslation.options = options;
    return;
  }

  const childFields = { ...(fieldTranslation.childFields ?? {}) };
  if (value === null) {
    delete childFields[target.childName];
  } else {
    childFields[target.childName] = value;
  }
  fieldTranslation.childFields = childFields;
}

/**
 * Apply a flat `path -> translated text` patch. The caller has already
 * validated that every path belongs to the form. Empty values delete the
 * translation and its source hash. Edited strings are marked current.
 */
export function applyTranslationsPatch(params: {
  form: TranslationForm;
  fields: readonly TranslationField[];
  language: LanguageCode;
  patch: Record<string, string | null | undefined>;
}): FormLanguageTranslation {
  const { form, fields, language, patch } = params;
  const stringsByPath = new Map(
    collectTranslatableStrings(form, fields).map((string) => [
      string.path,
      string,
    ]),
  );
  const existing = getLanguageBlock(form, language);
  const block: FormLanguageTranslation = {
    form: { ...(existing?.form ?? {}) },
    fields: structuredClone(existing?.fields ?? {}),
    sources: { ...(existing?.sources ?? {}) },
  };

  for (const [path, rawValue] of Object.entries(patch)) {
    const source = stringsByPath.get(path);
    if (!source) {
      throw new Error(`Unknown translation key: ${path}`);
    }

    const value = typeof rawValue === "string" ? rawValue.trim() : "";
    if (!value) {
      setAtTarget(block, source.target, null);
      delete block.sources[path];
      continue;
    }

    if (value.length > source.maxLength) {
      throw new Error(
        `Translation for "${path}" cannot exceed ${source.maxLength} characters`,
      );
    }

    setAtTarget(block, source.target, value);
    block.sources[path] = hashSourceText(source.text);
  }

  return block;
}

export type TranslationStatus = "missing" | "outdated" | "ok";

export type TranslationStatusResult = {
  byPath: Record<string, TranslationStatus>;
  counts: Record<TranslationStatus, number>;
};

/**
 * Compute per-string translation status against the current default-language
 * source. "Outdated" is derived from the stored source hash; nothing extra is
 * written when the source changes.
 */
export function getTranslationStatus(
  form: TranslationForm,
  fields: readonly TranslationField[],
  language: LanguageCode,
): TranslationStatusResult {
  const block = getLanguageBlock(form, language);
  const byPath: Record<string, TranslationStatus> = {};
  const counts: Record<TranslationStatus, number> = {
    missing: 0,
    outdated: 0,
    ok: 0,
  };

  for (const string of collectTranslatableStrings(form, fields)) {
    const translated = getTranslationAtPath(block, string.path);
    let status: TranslationStatus;

    if (!translated || translated.trim().length === 0) {
      status = "missing";
    } else if (block?.sources?.[string.path] !== hashSourceText(string.text)) {
      status = "outdated";
    } else {
      status = "ok";
    }

    byPath[string.path] = status;
    counts[status] += 1;
  }

  return { byPath, counts };
}

function getTranslationAtPath(
  block: FormLanguageTranslation | undefined,
  path: string,
): string | undefined {
  if (!block) return undefined;

  if (path.startsWith("form.")) {
    const key = path.slice("form.".length) as FormTranslationKey;
    return block.form[key];
  }

  const match = /^fields\.([^.]+)\.(.+)$/.exec(path);
  if (!match) return undefined;

  const [, fieldId, rest] = match;
  if (!fieldId || !rest) return undefined;
  const fieldTranslation = block.fields[fieldId];
  if (!fieldTranslation) return undefined;

  if (rest === "fieldName" || rest === "fieldDescription") {
    return fieldTranslation[rest];
  }

  if (rest.startsWith("options.")) {
    return fieldTranslation.options?.[rest.slice("options.".length)];
  }

  if (rest.startsWith("childFields.")) {
    return fieldTranslation.childFields?.[rest.slice("childFields.".length)];
  }

  if (
    rest === "placeholder" ||
    rest === "lowLabel" ||
    rest === "highLabel" ||
    rest === "prefix" ||
    rest === "suffix" ||
    rest === "helpText"
  ) {
    return fieldTranslation[rest];
  }

  return undefined;
}

/**
 * Read one stored translation by its stable path. Used by the editor.
 */
export function getTranslationValue(
  form: TranslationForm,
  language: LanguageCode,
  path: string,
): string | undefined {
  return getTranslationAtPath(getLanguageBlock(form, language), path);
}

/**
 * Move option translations that were keyed by label to the option's stable id.
 *
 * Ids are assigned lazily, so a translation can be saved under
 * `options["Yes"]` before that option has an id. Once an id exists the
 * inventory only collects `options[option.id]`, and pruning would otherwise
 * delete the label-keyed entry. Pass the pre-save fields as `previousFields`
 * when the same update also renames an option.
 */
export function remapOptionTranslationKeys(
  translations: FormTranslations | null | undefined,
  fields: readonly TranslationField[],
  previousFields: ReadonlyArray<
    Pick<TranslationField, "id" | "fieldConfiguration">
  > = [],
): FormTranslations {
  const previousById = new Map(
    previousFields.map((field) => [field.id, field]),
  );
  const remaps = new Map<string, ReadonlyMap<string, string>>();

  for (const field of fields) {
    const config = field.fieldConfiguration;
    if (config.inputType !== "multipleChoice") continue;

    const previousConfig = previousById.get(field.id)?.fieldConfiguration;
    const previousOptions =
      previousConfig?.inputType === "multipleChoice"
        ? previousConfig.inputConfiguration.options
        : undefined;
    const previousByValue = new Map(
      (previousOptions ?? []).map((option) => [option.value, option]),
    );

    const byLabel = new Map<string, string>();
    for (const [index, option] of config.inputConfiguration.options.entries()) {
      const newKey = getOptionKey(option);
      const exact = previousByValue.get(option.value);

      if (exact) {
        const oldKey = getOptionKey(exact);
        if (oldKey !== newKey) byLabel.set(oldKey, newKey);
        continue;
      }

      const previousOption = previousOptions?.[index];
      if (previousOption && !previousOption.id) {
        const oldKey = getOptionKey(previousOption);
        if (oldKey !== newKey) byLabel.set(oldKey, newKey);
        continue;
      }

      // No previous configuration was available; the old key may still be the
      // option's current label.
      if (option.value !== newKey) {
        byLabel.set(option.value, newKey);
      }
    }

    if (byLabel.size > 0) remaps.set(field.id, byLabel);
  }

  if (remaps.size === 0 || !translations) {
    return translations ?? {};
  }

  const result: FormTranslations = {};

  for (const [language, block] of Object.entries(translations)) {
    if (!block) continue;

    const nextFields = structuredClone(block.fields);
    const nextSources = { ...block.sources };
    let changed = false;

    for (const [fieldId, byLabel] of remaps) {
      const fieldTranslation = nextFields[fieldId];
      const options = fieldTranslation?.options;
      if (!fieldTranslation || !options) continue;

      let optionsChanged = false;

      for (const [oldKey, newKey] of byLabel) {
        if (!(oldKey in options)) continue;

        const value = options[oldKey];
        if (value !== undefined && options[newKey] === undefined) {
          options[newKey] = value;
        }
        delete options[oldKey];
        optionsChanged = true;

        const oldPath = `fields.${fieldId}.options.${oldKey}`;
        const newPath = `fields.${fieldId}.options.${newKey}`;
        if (nextSources[oldPath] !== undefined) {
          if (nextSources[newPath] === undefined) {
            nextSources[newPath] = nextSources[oldPath] as string;
          }
          delete nextSources[oldPath];
        }
      }

      if (optionsChanged) {
        if (Object.keys(options).length === 0) {
          fieldTranslation.options = undefined;
        }
        changed = true;
      }
    }

    result[language as LanguageCode] = changed
      ? { form: block.form, fields: nextFields, sources: nextSources }
      : block;
  }

  return result;
}

/**
 * Drop translations for deleted fields, options and child fields.
 * Disabled languages keep their stored translation so re-enabling restores it.
 */
export function pruneTranslations(
  form: TranslationForm,
  fields: readonly TranslationField[],
): FormTranslations {
  const translations = form.translations ?? {};
  const fieldsById = new Map(fields.map((field) => [field.id, field]));
  const validPaths = new Set(
    collectTranslatableStrings(form, fields).map((string) => string.path),
  );

  const result: FormTranslations = {};

  for (const [language, block] of Object.entries(translations)) {
    if (!block) continue;
    const prunedFields: FormLanguageTranslation["fields"] = {};

    for (const [fieldId, fieldTranslation] of Object.entries(block.fields)) {
      const field = fieldsById.get(fieldId);
      if (!field) continue;

      const next = { ...fieldTranslation };

      if (next.options) {
        const validOptionKeys =
          field.fieldConfiguration.inputType === "multipleChoice"
            ? new Set(
                field.fieldConfiguration.inputConfiguration.options.map(
                  (option) => getOptionKey(option),
                ),
              )
            : new Set<string>();
        next.options = Object.fromEntries(
          Object.entries(next.options).filter(([key]) =>
            validOptionKeys.has(key),
          ),
        );
        if (Object.keys(next.options).length === 0) next.options = undefined;
      }

      if (next.childFields) {
        const validChildNames =
          field.fieldConfiguration.inputType === "repeatableGroup"
            ? new Set(
                field.fieldConfiguration.inputConfiguration.childFields.map(
                  (childField) => childField.name,
                ),
              )
            : new Set<string>();
        next.childFields = Object.fromEntries(
          Object.entries(next.childFields).filter(([name]) =>
            validChildNames.has(name),
          ),
        );
        if (Object.keys(next.childFields).length === 0) {
          next.childFields = undefined;
        }
      }

      if (Object.keys(next).length > 0) {
        prunedFields[fieldId] = next;
      }
    }

    result[language as LanguageCode] = {
      form: block.form,
      fields: prunedFields,
      sources: Object.fromEntries(
        Object.entries(block.sources ?? {}).filter(
          ([path]) => path.startsWith("form.") || validPaths.has(path),
        ),
      ),
    };
  }

  return result;
}

// ---------------------------------------------------------------------------
// Canonical multiple-choice answers
// ---------------------------------------------------------------------------

/**
 * Map a label the respondent could have seen in another language back to the
 * default-language option value. Free text (including an "Other" answer) is
 * returned unchanged.
 */
export function normalizeMultipleChoiceAnswer(
  form: TranslationForm,
  field: TranslationField,
  answer: string,
): string {
  const config = field.fieldConfiguration;
  if (config.inputType !== "multipleChoice") return answer;

  const defaultLanguage = (form.defaultLanguage ??
    DEFAULT_LANGUAGE) as LanguageCode;
  const otherLanguages = getFormLanguages(form).filter(
    (language) => language !== defaultLanguage,
  );

  const translatedToCanonical = new Map<string, string>();
  for (const language of otherLanguages) {
    const options = getLanguageBlock(form, language)?.fields?.[field.id]
      ?.options;
    if (!options) continue;
    for (const option of config.inputConfiguration.options) {
      const translated = options[getOptionKey(option)];
      if (translated?.trim()) {
        translatedToCanonical.set(translated.trim(), option.value);
      }
    }
  }

  if (translatedToCanonical.size === 0) return answer;

  if (config.inputConfiguration.allowMultiple) {
    return answer
      .split(", ")
      .map((token) => translatedToCanonical.get(token.trim()) ?? token.trim())
      .join(", ");
  }

  return translatedToCanonical.get(answer.trim()) ?? answer;
}
