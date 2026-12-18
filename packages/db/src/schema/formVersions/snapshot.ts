import { z } from "zod/v4";

import {
  DEFAULT_FORM_DESIGN,
  FORM_SECTIONS_ENUMS,
  type FormSections,
} from "../formDesigns/constants";
import {
  formDesignThemeSchema,
  resolveFormDesignTheme,
} from "../formDesigns/theme";
import { selectFormFieldSchema } from "../formFields";
import type { FormField } from "../formFields";
import { selectFormSchema } from "../forms";
import type { Form } from "../forms";
import { DEFAULT_FORM_TONE } from "../forms/tone";
import { getSafeFormFieldsOrders } from "../forms/utils";
import { colorCodeSchema } from "../lib";

/**
 * The form settings that are frozen into a version. Volatile bookkeeping
 * columns (`isPublished`, `publishedAt`, `createdAt`, `updatedAt`) stay on the
 * live `Form` row so a draft that is edited and reverted still hashes clean.
 */
export const formVersionSnapshotFormSchema = selectFormSchema.omit({
  isPublished: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
});

const SNAPSHOT_SCREEN_TYPES = [
  FORM_SECTIONS_ENUMS.landingScreen,
  FORM_SECTIONS_ENUMS.questionsScreen,
  FORM_SECTIONS_ENUMS.endingScreen,
] as const;

/** Independent design rows stored in a new version snapshot. */
export const formDesignSnapshotSchema = z.object({
  screenType: z.enum(SNAPSHOT_SCREEN_TYPES),
  backgroundColor: colorCodeSchema,
  fontColor: colorCodeSchema,
  theme: formDesignThemeSchema.nullable().default(null),
});

export type FormDesignSnapshot = z.infer<typeof formDesignSnapshotSchema>;

/**
 * Legacy snapshots also contain a `default-screen` row and `useDefaultDesign`
 * flags. They are accepted on read and normalized to independent designs.
 */
export const storedFormDesignSnapshotSchema = z.object({
  screenType: z.enum([...SNAPSHOT_SCREEN_TYPES, "default-screen"]),
  backgroundColor: colorCodeSchema,
  fontColor: colorCodeSchema,
  useDefaultDesign: z.boolean().optional(),
  theme: formDesignThemeSchema.nullable().default(null),
});

export type StoredFormDesignSnapshot = z.infer<
  typeof storedFormDesignSnapshotSchema
>;

export type FormDesignSnapshotSource = {
  screenType: FormSections;
  backgroundColor: string;
  fontColor: string;
  theme?: unknown;
  createdAt?: Date | string | null;
};

/**
 * A full, ordered snapshot of a form as it was published. Field ids are kept
 * so conversations, spreadsheet column mappings and webhooks can keep pointing
 * at the same field after the draft changes.
 */
export const formVersionSnapshotSchema = z.object({
  form: formVersionSnapshotFormSchema,
  formFields: selectFormFieldSchema.array(),
  formDesigns: storedFormDesignSnapshotSchema.array().optional(),
});

export type FormVersionSnapshot = z.infer<typeof formVersionSnapshotSchema>;
export type FormVersionSnapshotForm = z.infer<
  typeof formVersionSnapshotFormSchema
>;

function toSnapshotDate(value: Date | string | null | undefined): number {
  if (!value) {
    return 0;
  }
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? 0 : time;
}

/**
 * Reduce `FormDesign` rows to the snapshot shape. Duplicate rows for the same
 * screenType are resolved the way the viewer does: the oldest row wins.
 */
export function buildFormDesignSnapshots(
  rows: readonly FormDesignSnapshotSource[],
): FormDesignSnapshot[] {
  const ordered = [...rows].sort(
    (first, second) =>
      toSnapshotDate(first.createdAt) - toSnapshotDate(second.createdAt),
  );
  const seen = new Set<FormSections>();
  const snapshots: FormDesignSnapshot[] = [];

  for (const row of ordered) {
    if (seen.has(row.screenType)) {
      continue;
    }
    seen.add(row.screenType);
    snapshots.push({
      screenType: row.screenType,
      backgroundColor: row.backgroundColor,
      fontColor: row.fontColor,
      theme: row.theme == null ? null : resolveFormDesignTheme(row.theme),
    });
  }

  return snapshots.sort((first, second) =>
    first.screenType.localeCompare(second.screenType),
  );
}

/**
 * Turn legacy snapshots (with a shared `default-screen` row or
 * `useDefaultDesign` flags) into independent per-screen designs, preserving
 * the design each screen actually rendered.
 */
export function normalizeFormDesignSnapshots(
  designs: readonly StoredFormDesignSnapshot[],
): FormDesignSnapshot[] {
  const byType = new Map<string, StoredFormDesignSnapshot>();
  for (const design of designs) {
    if (!byType.has(design.screenType)) {
      byType.set(design.screenType, design);
    }
  }

  const legacyDefault = byType.get("default-screen");
  const defaultDesign = legacyDefault
    ? {
        backgroundColor: legacyDefault.backgroundColor,
        fontColor: legacyDefault.fontColor,
        theme:
          legacyDefault.theme == null
            ? null
            : resolveFormDesignTheme(legacyDefault.theme),
      }
    : null;

  const normalized: FormDesignSnapshot[] = [];

  for (const screenType of SNAPSHOT_SCREEN_TYPES) {
    const row = byType.get(screenType);
    if (row && row.useDefaultDesign !== true) {
      normalized.push({
        screenType,
        backgroundColor: row.backgroundColor,
        fontColor: row.fontColor,
        theme: row.theme == null ? null : resolveFormDesignTheme(row.theme),
      });
      continue;
    }

    if (defaultDesign) {
      normalized.push({ screenType, ...defaultDesign });
    } else if (row) {
      normalized.push({
        screenType,
        backgroundColor: DEFAULT_FORM_DESIGN.backgroundColor,
        fontColor: DEFAULT_FORM_DESIGN.fontColor,
        theme: null,
      });
    }
  }

  return normalized.sort((first, second) =>
    first.screenType.localeCompare(second.screenType),
  );
}

/**
 * Build the snapshot that a publish would store right now.
 *
 * The field order is resolved through `formFieldsOrders`, so reordering alone
 * changes the snapshot (and therefore the draft hash).
 */
export function buildFormVersionSnapshot(
  form: Form,
  formFields: FormField[],
  formDesigns?: readonly FormDesignSnapshotSource[],
): FormVersionSnapshot {
  const {
    isPublished: _isPublished,
    publishedAt: _publishedAt,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    ...formSettings
  } = form;

  const fieldsById = new Map(formFields.map((field) => [field.id, field]));
  const orderedFields: FormField[] = [];
  const seenFieldIds = new Set<string>();

  for (const fieldId of getSafeFormFieldsOrders(form, formFields)) {
    const field = fieldsById.get(fieldId);
    if (!field || seenFieldIds.has(field.id)) {
      continue;
    }
    orderedFields.push(field);
    seenFieldIds.add(field.id);
  }

  // Keep a field that is not in `formFieldsOrders` instead of silently
  // dropping it from the published version.
  for (const field of formFields) {
    if (!seenFieldIds.has(field.id)) {
      orderedFields.push(field);
      seenFieldIds.add(field.id);
    }
  }

  return {
    form: {
      ...formSettings,
      tone: formSettings.tone ?? DEFAULT_FORM_TONE,
      formFieldsOrders: orderedFields.map((field) => field.id),
    },
    formFields: orderedFields,
    ...(formDesigns !== undefined
      ? { formDesigns: buildFormDesignSnapshots(formDesigns) }
      : {}),
  };
}
