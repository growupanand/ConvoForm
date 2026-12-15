import {
  DEFAULT_FORM_DESIGN,
  DEFAULT_FORM_DESIGN_THEME,
  type FormDesignTheme,
  type FormSections,
  isDefaultFormDesignTheme,
  resolveFormDesignTheme,
} from "@convoform/db/src/schema";

/**
 * Local, unsaved design values for one screen. The editor keeps these in
 * memory and pushes them to the preview immediately; nothing is persisted
 * until the admin clicks "Save changes".
 */
export type FormDesignDraft = {
  backgroundColor: string;
  fontColor: string;
  useDefaultDesign: boolean;
  theme: FormDesignTheme;
};

export type FormDesignDraftMap = Partial<Record<FormSections, FormDesignDraft>>;

type StoredFormDesignLike = {
  backgroundColor: string;
  fontColor: string;
  useDefaultDesign: boolean;
  theme?: unknown;
};

export function buildFormDesignDraft(
  design: StoredFormDesignLike,
): FormDesignDraft {
  return {
    backgroundColor: design.backgroundColor,
    fontColor: design.fontColor,
    useDefaultDesign: design.useDefaultDesign,
    theme: resolveFormDesignTheme(design.theme),
  };
}

export function createDefaultFormDesignDraft(
  useDefaultDesign: boolean,
): FormDesignDraft {
  return {
    backgroundColor: DEFAULT_FORM_DESIGN.backgroundColor,
    fontColor: DEFAULT_FORM_DESIGN.fontColor,
    useDefaultDesign,
    theme: { ...DEFAULT_FORM_DESIGN_THEME },
  };
}

function normalizeColor(color: string | null): string | null {
  return color ? color.trim().toUpperCase() : null;
}

export function areFormDesignThemesEqual(
  first: FormDesignTheme,
  second: FormDesignTheme,
): boolean {
  return (
    normalizeColor(first.buttonColor) === normalizeColor(second.buttonColor) &&
    normalizeColor(first.buttonTextColor) ===
      normalizeColor(second.buttonTextColor) &&
    normalizeColor(first.accentColor) === normalizeColor(second.accentColor) &&
    normalizeColor(first.brandColor) === normalizeColor(second.brandColor) &&
    first.cornerRadius === second.cornerRadius &&
    first.presetId === second.presetId
  );
}

export function areFormDesignDraftsEqual(
  first: FormDesignDraft,
  second: FormDesignDraft,
): boolean {
  return (
    normalizeColor(first.backgroundColor) ===
      normalizeColor(second.backgroundColor) &&
    normalizeColor(first.fontColor) === normalizeColor(second.fontColor) &&
    first.useDefaultDesign === second.useDefaultDesign &&
    areFormDesignThemesEqual(first.theme, second.theme)
  );
}

/**
 * Payload for `formDesign.patch`. A theme that matches the default look is
 * stored as `null`, matching the reset-to-default contract.
 */
export function toFormDesignPatch(draft: FormDesignDraft) {
  return {
    backgroundColor: draft.backgroundColor,
    fontColor: draft.fontColor,
    useDefaultDesign: draft.useDefaultDesign,
    theme: isDefaultFormDesignTheme(draft.theme) ? null : draft.theme,
  };
}
