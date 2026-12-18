import { DEFAULT_FORM_DESIGN } from "./constants";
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
 * Resolve the design for one screen from its own row. Screens are independent;
 * a missing row falls back to DEFAULT_FORM_DESIGN.
 *
 * When duplicate rows exist for a screenType, the oldest row wins to match the
 * historical viewer behaviour (rows loaded oldest first, first match used).
 */
export function resolveScreenFormDesign(
  designs: readonly FormDesignLike[] | null | undefined,
  screenType: FormSections,
): ResolvedFormDesign {
  const screenRow = findOldestRow(designs, screenType);

  if (!screenRow) {
    return DEFAULT_RESOLVED_FORM_DESIGN;
  }

  return toResolved(screenRow);
}
