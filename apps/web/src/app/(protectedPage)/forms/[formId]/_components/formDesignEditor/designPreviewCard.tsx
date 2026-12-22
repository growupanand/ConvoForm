"use client";

import { getFormDesignCssVariables } from "@/components/formViewer/formDesignStyles";
import {
  DEFAULT_THEME_COLORS,
  type FormDesignTheme,
  getReadableTextColor,
} from "@convoform/db/src/schema";

function getPreviewRadius(
  cornerRadius: FormDesignTheme["cornerRadius"],
  defaultValue: string,
): string {
  switch (cornerRadius) {
    case "square":
      return "0px";
    case "rounded":
      return "0.5rem";
    case "pill":
      return "9999px";
    default:
      return defaultValue;
  }
}

type Props = {
  backgroundColor: string;
  fontColor: string;
  theme: FormDesignTheme;
};

export function DesignPreviewCard({
  backgroundColor,
  fontColor,
  theme,
}: Readonly<Props>) {
  const buttonBackground =
    theme.buttonColor ?? DEFAULT_THEME_COLORS.buttonColor;
  const buttonForeground =
    theme.buttonTextColor ?? DEFAULT_THEME_COLORS.buttonTextColor;
  const accentBackground = theme.accentColor ?? "#E5E7EB";
  const accentForeground = theme.accentColor
    ? getReadableTextColor(theme.accentColor)
    : "#0D1830";
  const buttonRadius = getPreviewRadius(theme.cornerRadius, "9999px");
  const inputRadius = getPreviewRadius(theme.cornerRadius, "6px");

  return (
    <div
      className="mb-4 rounded-xl border p-4 shadow-xs transition-colors"
      style={{
        ...getFormDesignCssVariables(theme),
        backgroundColor,
        color: fontColor,
      }}
    >
      <p className="text-[10px] font-medium uppercase tracking-[0.08em] opacity-60">
        Sample form
      </p>
      <p className="mt-1 text-base font-semibold leading-tight">
        Tell us about you
      </p>
      <div
        className="mt-3 flex h-8 items-center border px-2 text-xs"
        style={{
          borderColor: `${fontColor}33`,
          borderRadius: inputRadius,
          opacity: 0.75,
        }}
      >
        Type your answer...
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span
          className="inline-flex h-8 items-center px-4 text-xs font-semibold"
          style={{
            backgroundColor: buttonBackground,
            color: buttonForeground,
            borderRadius: buttonRadius,
          }}
        >
          Start
        </span>
        <span
          className="inline-flex h-8 items-center border px-3 text-xs font-medium"
          style={{
            backgroundColor: accentBackground,
            color: accentForeground,
            borderColor: accentBackground,
            borderRadius: inputRadius,
          }}
        >
          Choice
        </span>
      </div>
    </div>
  );
}
