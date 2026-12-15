import { DEFAULT_FORM_DESIGN, FORM_SECTIONS_ENUMS } from "./constants";
import type { FormSections } from "./constants";
import {
  DEFAULT_FORM_DESIGN_THEME,
  type FormDesignTheme,
  resolveFormDesignTheme,
} from "./theme";

export type FormDesignLike = {
  screenType: FormSections;
  backgroundColor: string;
  fontColor: string;
  useDefaultDesign: boolean;
  theme?: unknown;
  createdAt?: Date | string;
};

export type ResolvedFormDesign = {
  backgroundColor: string;
  fontColor: string;
  theme: FormDesignTheme;
};

export const DEFAULT_RESOLVED_FORM_DESIGN: ResolvedFormDesign = {
  backgroundColor: DEFAULT_FORM_DESIGN.backgroundColor,
  fontColor: DEFAULT_FORM_DESIGN.fontColor,
  theme: DEFAULT_FORM_DESIGN_THEME,
};

function toResolved(
  row: Pick<FormDesignLike, "backgroundColor" | "fontColor" | "theme">,
): ResolvedFormDesign {
  return {
    backgroundColor: row.backgroundColor,
    fontColor: row.fontColor,
    theme: resolveFormDesignTheme(row.theme),
  };
}

function toTime(value: Date | string | undefined): number {
  if (!value) {
    return Number.POSITIVE_INFINITY;
  }
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time;
}

function findOldestRow(
  designs: readonly FormDesignLike[] | null | undefined,
  screenType: FormSections,
): FormDesignLike | undefined {
  const matches =
    designs?.filter((design) => design.screenType === screenType) ?? [];
  if (matches.length <= 1) {
    return matches[0];
  }

  return matches.reduce((oldest, candidate) =>
    toTime(candidate.createdAt) < toTime(oldest.createdAt) ? candidate : oldest,
  );
}

/**
 * Resolve the design for one screen. The screen row supplies colors and theme
 * together, unless it is missing or uses the default theme, in which case the
 * default-screen row supplies both.
 *
 * When duplicate rows exist for a screenType, the oldest row wins to match the
 * historical viewer behaviour (rows loaded oldest first, first match used).
 */
export function resolveScreenFormDesign(
  designs: readonly FormDesignLike[] | null | undefined,
  screenType: FormSections,
): ResolvedFormDesign {
  const defaultRow = findOldestRow(designs, FORM_SECTIONS_ENUMS.defaultScreen);
  const defaultDesign = defaultRow
    ? toResolved(defaultRow)
    : DEFAULT_RESOLVED_FORM_DESIGN;

  if (screenType === FORM_SECTIONS_ENUMS.defaultScreen) {
    return defaultDesign;
  }

  const screenRow = findOldestRow(designs, screenType);

  if (!screenRow || screenRow.useDefaultDesign) {
    return defaultDesign;
  }

  return toResolved(screenRow);
}

export function getDefaultScreenFormDesign(
  designs: readonly FormDesignLike[] | null | undefined,
): ResolvedFormDesign {
  return resolveScreenFormDesign(designs, FORM_SECTIONS_ENUMS.defaultScreen);
}
