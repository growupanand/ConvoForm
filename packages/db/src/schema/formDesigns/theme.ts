import { z } from "zod/v4";
import { colorCodeSchema } from "../lib";

export const CORNER_RADIUS_VALUES = [
  "default",
  "square",
  "rounded",
  "pill",
] as const;

export const cornerRadiusSchema = z.enum(CORNER_RADIUS_VALUES);

export type CornerRadius = z.infer<typeof cornerRadiusSchema>;

export const formDesignThemeSchema = z
  .object({
    buttonColor: colorCodeSchema.nullable().default(null),
    buttonTextColor: colorCodeSchema.nullable().default(null),
    accentColor: colorCodeSchema.nullable().default(null),
    cornerRadius: cornerRadiusSchema.default("default"),
    presetId: z.string().max(40).nullable().default(null),
    brandColor: colorCodeSchema.nullable().default(null),
  })
  .strict();

export type FormDesignTheme = z.infer<typeof formDesignThemeSchema>;

/**
 * Partial theme accepted by `formDesign.patch`. Unknown keys are rejected so a
 * typo in a setting name can never be silently persisted.
 */
export const formDesignThemePatchSchema = z
  .object({
    buttonColor: colorCodeSchema.nullable().optional(),
    buttonTextColor: colorCodeSchema.nullable().optional(),
    accentColor: colorCodeSchema.nullable().optional(),
    cornerRadius: cornerRadiusSchema.optional(),
    presetId: z.string().max(40).nullable().optional(),
    brandColor: colorCodeSchema.nullable().optional(),
  })
  .strict();

export type FormDesignThemePatch = z.infer<typeof formDesignThemePatchSchema>;

export const DEFAULT_FORM_DESIGN_THEME: FormDesignTheme =
  formDesignThemeSchema.parse({});

/**
 * Defaults used by the editor and contrast helpers when a theme value is
 * `null` (which means "keep today's classes").
 */
export const DEFAULT_THEME_COLORS = {
  buttonColor: "#0F172A",
  buttonTextColor: "#F8FAFC",
  accentColor: "#0F172A",
} as const;

/**
 * Stored themes edited by hand or written by an older client may be malformed.
 * Rendering never throws: an invalid value falls back to the default theme.
 */
export function resolveFormDesignTheme(value: unknown): FormDesignTheme {
  if (value == null) {
    return { ...DEFAULT_FORM_DESIGN_THEME };
  }

  const parsed = formDesignThemeSchema.safeParse(value);
  return parsed.success ? parsed.data : { ...DEFAULT_FORM_DESIGN_THEME };
}

export function isDefaultFormDesignTheme(
  theme: Partial<FormDesignTheme> | null | undefined,
): boolean {
  if (!theme) {
    return true;
  }

  return (
    (theme.buttonColor ?? null) === null &&
    (theme.buttonTextColor ?? null) === null &&
    (theme.accentColor ?? null) === null &&
    (theme.cornerRadius ?? "default") === "default" &&
    (theme.presetId ?? null) === null &&
    (theme.brandColor ?? null) === null
  );
}

/**
 * CSS value for the custom corner-radius variable. `null` keeps each
 * element's current per-element radius.
 */
export function getCornerRadiusCssValue(
  cornerRadius: CornerRadius | null | undefined,
): string | null {
  switch (cornerRadius) {
    case "square":
      return "0";
    case "rounded":
      return "0.5rem";
    case "pill":
      return "9999px";
    default:
      return null;
  }
}
