"use client";

import { cn } from "@/lib/utils";
import {
  DEFAULT_THEME_COLORS,
  FORM_DESIGN_PRESETS,
  type FormDesignPreset,
  type FormDesignTheme,
} from "@convoform/db/src/schema";
import { Check } from "lucide-react";

type Props = {
  theme: FormDesignTheme;
  backgroundColor: string;
  fontColor: string;
  isDefaultScreen: boolean;
  disabled?: boolean;
  onSelect: (preset: FormDesignPreset) => void;
};

function isPresetSelected(
  preset: FormDesignPreset,
  theme: FormDesignTheme,
  backgroundColor: string,
  fontColor: string,
  isDefaultScreen: boolean,
): boolean {
  if (preset.id === "default") {
    return (
      isDefaultScreen &&
      theme.presetId == null &&
      theme.buttonColor == null &&
      theme.buttonTextColor == null &&
      theme.accentColor == null &&
      backgroundColor.toUpperCase() ===
        preset.colors.backgroundColor.toUpperCase() &&
      fontColor.toUpperCase() === preset.colors.fontColor.toUpperCase()
    );
  }

  return theme.presetId === preset.id;
}

export function ThemePresetPicker({
  theme,
  backgroundColor,
  fontColor,
  isDefaultScreen,
  disabled,
  onSelect,
}: Readonly<Props>) {
  return (
    <div
      role="group"
      aria-label="Theme presets"
      className="grid grid-cols-3 gap-2"
    >
      {FORM_DESIGN_PRESETS.map((preset) => {
        const isSelected = isPresetSelected(
          preset,
          theme,
          backgroundColor,
          fontColor,
          isDefaultScreen,
        );
        const buttonColor =
          preset.colors.buttonColor ?? DEFAULT_THEME_COLORS.buttonColor;
        const accentColor =
          preset.colors.accentColor ?? DEFAULT_THEME_COLORS.accentColor;

        return (
          <button
            key={preset.id}
            type="button"
            data-testid={`design-preset-${preset.id}`}
            aria-pressed={isSelected}
            disabled={disabled}
            onClick={() => onSelect(preset)}
            className={cn(
              "flex flex-col gap-1.5 rounded-lg border p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60",
              isSelected
                ? "border-foreground/40 ring-1 ring-foreground/25"
                : "border-border hover:border-foreground/25",
            )}
          >
            <span
              aria-hidden="true"
              className="flex h-6 items-center gap-1 rounded-md border border-black/5 px-1.5"
              style={{ backgroundColor: preset.colors.backgroundColor }}
            >
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: preset.colors.fontColor }}
              />
              <span
                className="h-2 w-3 rounded-full"
                style={{ backgroundColor: buttonColor }}
              />
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: accentColor }}
              />
            </span>
            <span className="flex items-center justify-between gap-1 text-[11px] font-medium">
              {preset.name}
              {isSelected && <Check className="size-3 shrink-0" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}
