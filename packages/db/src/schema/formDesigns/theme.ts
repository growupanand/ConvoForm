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

export const FONT_SIZE_VALUES = ["small", "medium", "large", "xlarge"] as const;

export const fontSizeSchema = z.enum(FONT_SIZE_VALUES);

export type FontSize = z.infer<typeof fontSizeSchema>;

export const DEFAULT_FONT_SIZE: FontSize = "medium";

/**
 * Preset scales applied to the form's text styles. `medium` keeps the current
 * look; the others multiply every Tailwind text-size token on the viewer.
 */
export const FORM_FONT_SIZE_OPTIONS: readonly {
  value: FontSize;
  label: string;
  scale: number;
}[] = [
  { value: "small", label: "Small", scale: 0.875 },
  { value: "medium", label: "Medium", scale: 1 },
  { value: "large", label: "Large", scale: 1.125 },
  { value: "xlarge", label: "Extra large", scale: 1.25 },
];

export function getFontSizeScale(
  fontSize: FontSize | null | undefined,
): number {
  const option = FORM_FONT_SIZE_OPTIONS.find(
    (candidate) => candidate.value === fontSize,
  );
  return option?.scale ?? 1;
}

export const formDesignThemeSchema = z
  .object({
    buttonColor: colorCodeSchema.nullable().default(null),
    buttonTextColor: colorCodeSchema.nullable().default(null),
    accentColor: colorCodeSchema.nullable().default(null),
    cornerRadius: cornerRadiusSchema.default("default"),
    fontSize: fontSizeSchema.default(DEFAULT_FONT_SIZE),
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
    fontSize: fontSizeSchema.optional(),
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
    (theme.fontSize ?? DEFAULT_FONT_SIZE) === DEFAULT_FONT_SIZE &&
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
