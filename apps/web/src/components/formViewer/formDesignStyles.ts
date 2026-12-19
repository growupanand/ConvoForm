import {
  type FormDesignTheme,
  getCornerRadiusCssValue,
  getReadableTextColor,
} from "@convoform/db/src/schema";
import type { CSSProperties } from "react";

/**
 * CSS custom properties applied on the viewer wrapper for the current screen.
 * A variable is only set when the setting differs from today's look; an unset
 * variable keeps each component on its original app-token classes.
 */
export function getFormDesignCssVariables(
  theme: FormDesignTheme | null | undefined,
): CSSProperties {
  const variables: Record<string, string> = {};

  if (!theme) {
    return variables as CSSProperties;
  }

  if (theme.buttonColor) {
    variables["--cf-button"] = theme.buttonColor;
  }
  if (theme.buttonTextColor) {
    variables["--cf-button-text"] = theme.buttonTextColor;
  }
  if (theme.accentColor) {
    variables["--cf-accent"] = theme.accentColor;
    variables["--cf-accent-text"] = getReadableTextColor(theme.accentColor);
  }

  const radius = getCornerRadiusCssValue(theme.cornerRadius);
  if (radius) {
    variables["--cf-radius"] = radius;
  }

  return variables as CSSProperties;
}

export function getCornerRadiusClass(
  theme: FormDesignTheme | null | undefined,
): string | undefined {
  return theme && theme.cornerRadius !== "default"
    ? "rounded-[var(--cf-radius)]"
    : undefined;
}

export function getAccentFocusClass(
  theme: FormDesignTheme | null | undefined,
): string | undefined {
  return theme?.accentColor
    ? "focus-visible:ring-[color:var(--cf-accent,hsl(var(--ring)))]"
    : undefined;
}

/** Colour overrides for primary action buttons (button + button text). */
export function getPrimaryButtonClasses(
  theme: FormDesignTheme | null | undefined,
): string[] {
  if (!theme) {
    return [];
  }

  const classes: string[] = [];

  if (theme.buttonColor) {
    classes.push(
      "bg-[var(--cf-button,hsl(var(--primary)))]",
      "hover:bg-[color-mix(in_srgb,var(--cf-button,hsl(var(--primary)))_90%,transparent)]",
    );
  }
  if (theme.buttonTextColor) {
    classes.push("text-[var(--cf-button-text,hsl(var(--primary-foreground)))]");
  }

  const radius = getCornerRadiusClass(theme);
  if (radius) {
    classes.push(radius);
  }
  const focus = getAccentFocusClass(theme);
  if (focus) {
    classes.push(focus);
  }

  return classes;
}

/** Radius and focus-ring overrides for buttons that are not colored by the button setting. */
export function getButtonChromeClasses(
  theme: FormDesignTheme | null | undefined,
): string[] {
  if (!theme) {
    return [];
  }

  const classes: string[] = [];
  const radius = getCornerRadiusClass(theme);
  if (radius) {
    classes.push(radius);
  }
  const focus = getAccentFocusClass(theme);
  if (focus) {
    classes.push(focus);
  }
  return classes;
}

/** Accent overrides for single-choice chips. */
export function getSingleChoiceChipClasses(
  theme: FormDesignTheme | null | undefined,
): string[] {
  if (!theme) {
    return [];
  }

  const classes: string[] = [];

  if (theme.accentColor) {
    classes.push(
      "border-[var(--cf-accent,hsl(var(--emphasis)))]",
      "bg-[var(--cf-accent,hsl(var(--secondary)))]",
      "text-[var(--cf-accent-text,hsl(var(--secondary-foreground)))]",
      "hover:bg-[color-mix(in_srgb,var(--cf-accent,hsl(var(--secondary)))_90%,transparent)]",
      "hover:text-[var(--cf-accent-text,hsl(var(--secondary-foreground)))]",
    );
  }

  const radius = getCornerRadiusClass(theme);
  if (radius) {
    classes.push(radius);
  }
  const focus = getAccentFocusClass(theme);
  if (focus) {
    classes.push(focus);
  }

  return classes;
}

/** Accent overrides for multi-choice (outline) chips. */
export function getMultiChoiceChipClasses(
  theme: FormDesignTheme | null | undefined,
): string[] {
  if (!theme) {
    return [];
  }

  const classes: string[] = [];

  if (theme.accentColor) {
    classes.push("border-[var(--cf-accent,hsl(var(--input)))]");
  }

  const radius = getCornerRadiusClass(theme);
  if (radius) {
    classes.push(radius);
  }
  const focus = getAccentFocusClass(theme);
  if (focus) {
    classes.push(focus);
  }

  return classes;
}

export function getAccentCheckboxClasses(
  theme: FormDesignTheme | null | undefined,
): string[] {
  if (!theme) {
    return [];
  }

  const classes: string[] = [];

  if (theme.accentColor) {
    classes.push(
      "border-[var(--cf-accent,hsl(var(--primary)))]",
      "data-[state=checked]:bg-[var(--cf-accent,hsl(var(--primary)))]",
      "data-[state=checked]:border-[var(--cf-accent,hsl(var(--primary)))]",
      "data-[state=checked]:text-[var(--cf-accent-text,hsl(var(--primary-foreground)))]",
    );
  }

  const focus = getAccentFocusClass(theme);
  if (focus) {
    classes.push(focus);
  }

  return classes;
}

export function getAccentRatingClasses(
  theme: FormDesignTheme | null | undefined,
  isActive: boolean,
): string | undefined {
  if (isActive) {
    return theme?.accentColor
      ? "fill-[var(--cf-accent,#facc15)] text-[var(--cf-accent,#facc15)]"
      : "fill-yellow-400 text-yellow-400";
  }
  return "text-gray-300";
}

export function getAccentProgressIndicatorClass(
  theme: FormDesignTheme | null | undefined,
): string | undefined {
  return theme?.accentColor
    ? "bg-[var(--cf-accent,hsl(var(--muted-foreground)))]"
    : undefined;
}

export function getAccentSwitcherActiveClasses(
  theme: FormDesignTheme | null | undefined,
): string[] {
  if (!theme?.accentColor) {
    return ["bg-foreground text-background"];
  }

  return [
    "bg-[var(--cf-accent,hsl(var(--foreground)))]",
    "text-[var(--cf-accent-text,hsl(var(--background)))]",
    "focus-visible:outline-hidden",
    "focus-visible:ring-2",
    "focus-visible:ring-[color:var(--cf-accent,hsl(var(--ring)))]",
  ];
}

export function getBoxedInputClasses(
  theme: FormDesignTheme | null | undefined,
): string[] {
  if (!theme) {
    return [];
  }

  const classes: string[] = [];
  const radius = getCornerRadiusClass(theme);
  if (radius) {
    classes.push(radius);
  }
  const focus = getAccentFocusClass(theme);
  if (focus) {
    classes.push(focus);
  }
  return classes;
}
