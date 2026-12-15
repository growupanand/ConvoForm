"use client";

import { cn } from "@/lib/utils";
import {
  DEFAULT_FORM_DESIGN,
  DEFAULT_THEME_COLORS,
  FORM_SECTIONS_ENUMS,
  type FormDesignPreset,
  type FormDesignRenderSchema,
  type FormDesignTheme,
  type FormSections,
  generateBrandPalette,
  getReadableTextColor,
  isValidHexColor,
  normalizeHexColor,
} from "@convoform/db/src/schema";
import {
  MIN_CONTRAST_RATIO,
  contrastRatio,
} from "@convoform/db/src/schema/formDesigns/contrast";
import { Badge, Button, Input, Label } from "@convoform/ui";
import { Check, Pencil, Sparkles, Wand2 } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { DesignColorField } from "./designColorField";
import { DesignPreviewCard } from "./designPreviewCard";
import type { FormDesignDraft } from "./formDesignDraft";
import { ThemePresetPicker } from "./themePresetPicker";

type Props = {
  draft: FormDesignDraft;
  onChangeDraft: (
    updater: (current: FormDesignDraft) => FormDesignDraft,
  ) => void;
  isSavingFormDesign: boolean;
  currentSection: FormSections;
  defaultFormDesign: FormDesignRenderSchema;
};

type TabId = "theme" | "colors" | "shape";

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "theme", label: "Theme" },
  { id: "colors", label: "Colors" },
  { id: "shape", label: "Shape" },
];

const RADIUS_OPTIONS: Array<{
  value: FormDesignTheme["cornerRadius"];
  label: string;
}> = [
  { value: "default", label: "Default" },
  { value: "square", label: "Square" },
  { value: "rounded", label: "Rounded" },
  { value: "pill", label: "Pill" },
];

function getContrastWarning(
  foreground: string,
  background: string,
): string | null {
  const ratio = contrastRatio(foreground, background);
  if (ratio >= MIN_CONTRAST_RATIO) {
    return null;
  }
  return `Low contrast: ${ratio.toFixed(1)}:1 (needs 4.5:1)`;
}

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

function BrandModeControl({
  brandColor,
  disabled,
  onApply,
}: {
  brandColor: string | null;
  disabled?: boolean;
  onApply: (brandColor: string) => void;
}) {
  const inputId = useId();
  const [textValue, setTextValue] = useState(brandColor ?? "");
  const isInvalid = textValue.length > 0 && !isValidHexColor(textValue);

  useEffect(() => {
    setTextValue((previous) =>
      previous.trim().toUpperCase() === (brandColor ?? "").trim().toUpperCase()
        ? previous
        : brandColor ?? "",
    );
  }, [brandColor]);

  const applyColor = (value: string) => {
    const trimmed = value.trim();
    if (!isValidHexColor(trimmed)) {
      return;
    }

    const normalized = normalizeHexColor(trimmed);
    setTextValue(normalized);
    onApply(normalized);
  };

  return (
    <div className="rounded-lg border bg-muted/20 p-2.5">
      <div className="flex items-center gap-1.5">
        <Wand2 className="size-3.5 text-muted-foreground" />
        <Label htmlFor={inputId} className="text-xs font-medium">
          Brand mode
        </Label>
        <Badge variant="customInfo" className="px-1.5 py-0 text-[10px]">
          Beta
        </Badge>
        <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
          Pro
        </Badge>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <input
          type="color"
          aria-label="Brand mode color picker"
          value={
            isValidHexColor(textValue)
              ? normalizeHexColor(textValue)
              : DEFAULT_THEME_COLORS.buttonColor
          }
          disabled={disabled}
          onChange={(event) => applyColor(event.target.value.toUpperCase())}
          className="size-7 shrink-0 cursor-pointer rounded-md border border-input bg-background p-0.5 disabled:cursor-not-allowed disabled:opacity-50"
        />
        <Input
          id={inputId}
          data-testid="design-brand-color"
          value={textValue}
          disabled={disabled}
          placeholder="#2563EB"
          spellCheck={false}
          autoComplete="off"
          aria-invalid={isInvalid}
          onChange={(event) => {
            const next = event.target.value;
            setTextValue(next);
            if (/^#[0-9A-F]{6}$/i.test(next.trim())) {
              onApply(normalizeHexColor(next));
            }
          }}
          onBlur={() => {
            if (!isValidHexColor(textValue)) {
              setTextValue(brandColor ?? "");
              return;
            }
            const normalized = normalizeHexColor(textValue);
            setTextValue(normalized);
            if (normalized !== brandColor) {
              onApply(normalized);
            }
          }}
          className={cn(
            "h-8 font-mono text-xs uppercase",
            isInvalid && "border-destructive focus-visible:ring-destructive",
          )}
        />
      </div>
      <p className="mt-1.5 text-[10px] leading-4 text-muted-foreground">
        One color builds a readable light palette.
      </p>
      {isInvalid && (
        <p
          role="status"
          aria-live="polite"
          className="mt-1 text-[11px] text-destructive"
        >
          Use a hex color such as #2563EB.
        </p>
      )}
    </div>
  );
}

export function BasicDesignCard({
  draft,
  onChangeDraft,
  isSavingFormDesign,
  currentSection,
  defaultFormDesign,
}: Readonly<Props>) {
  const [activeTab, setActiveTab] = useState<TabId>("theme");

  const isDefaultScreen = currentSection === FORM_SECTIONS_ENUMS.defaultScreen;
  const isUsingDefaultDesign = !isDefaultScreen && draft.useDefaultDesign;

  const displayedBackground = isUsingDefaultDesign
    ? defaultFormDesign.backgroundColor
    : draft.backgroundColor;
  const displayedFont = isUsingDefaultDesign
    ? defaultFormDesign.fontColor
    : draft.fontColor;
  const displayedTheme: FormDesignTheme = isUsingDefaultDesign
    ? defaultFormDesign.theme
    : draft.theme;

  const fontWarning = getContrastWarning(displayedFont, displayedBackground);
  const buttonWarning = getContrastWarning(
    displayedTheme.buttonTextColor ?? DEFAULT_THEME_COLORS.buttonTextColor,
    displayedTheme.buttonColor ?? DEFAULT_THEME_COLORS.buttonColor,
  );

  const updateSurfaceColor = (
    key: "backgroundColor" | "fontColor",
    value: string,
  ) => {
    onChangeDraft((current) => ({
      ...current,
      [key]: value,
      useDefaultDesign: false,
      theme: { ...current.theme, presetId: null },
    }));
  };

  const updateThemeColor = (
    key: keyof Pick<
      FormDesignTheme,
      "buttonColor" | "buttonTextColor" | "accentColor"
    >,
    value: string,
  ) => {
    onChangeDraft((current) => ({
      ...current,
      useDefaultDesign: false,
      theme: {
        ...current.theme,
        [key]: value,
        presetId: null,
      },
    }));
  };

  const handlePresetSelect = (preset: FormDesignPreset) => {
    if (preset.id === "default" && !isDefaultScreen) {
      onChangeDraft((current) => ({ ...current, useDefaultDesign: true }));
      return;
    }

    onChangeDraft((current) => ({
      ...current,
      backgroundColor: preset.colors.backgroundColor,
      fontColor: preset.colors.fontColor,
      useDefaultDesign: isDefaultScreen ? current.useDefaultDesign : false,
      theme: {
        ...current.theme,
        buttonColor: preset.colors.buttonColor,
        buttonTextColor: preset.colors.buttonTextColor,
        accentColor: preset.colors.accentColor,
        presetId: preset.id === "default" ? null : preset.id,
      },
    }));
  };

  const handleBrandColorApply = (brandColor: string) => {
    const palette = generateBrandPalette(brandColor);

    onChangeDraft((current) => ({
      ...current,
      backgroundColor: palette.backgroundColor,
      fontColor: palette.fontColor,
      useDefaultDesign: false,
      theme: {
        ...current.theme,
        buttonColor: palette.buttonColor,
        buttonTextColor: palette.buttonTextColor,
        accentColor: palette.accentColor,
        brandColor: normalizeHexColor(brandColor),
        presetId: null,
      },
    }));
  };

  const handleCustomizeInherited = () => {
    onChangeDraft(() => ({
      backgroundColor: defaultFormDesign.backgroundColor,
      fontColor: defaultFormDesign.fontColor,
      useDefaultDesign: false,
      theme: { ...defaultFormDesign.theme },
    }));
  };

  const disabled = isSavingFormDesign;

  return (
    <div className="px-2 pb-6 pt-3">
      {isUsingDefaultDesign ? (
        <div className="rounded-lg border bg-muted/30 p-3">
          <p className="text-sm font-medium">
            Using the default screen&apos;s look
          </p>
          <p className="mt-1 text-xs leading-4 text-muted-foreground">
            This screen follows the default screen&apos;s colors and corners.
          </p>
          <div className="mt-2 flex items-center gap-1.5">
            {[
              {
                label: "Background",
                color: defaultFormDesign.backgroundColor,
              },
              { label: "Text", color: defaultFormDesign.fontColor },
              {
                label: "Button",
                color:
                  defaultFormDesign.theme.buttonColor ??
                  DEFAULT_THEME_COLORS.buttonColor,
              },
              {
                label: "Button text",
                color:
                  defaultFormDesign.theme.buttonTextColor ??
                  DEFAULT_THEME_COLORS.buttonTextColor,
              },
              {
                label: "Accent",
                color:
                  defaultFormDesign.theme.accentColor ??
                  DEFAULT_THEME_COLORS.accentColor,
              },
            ].map(({ label, color }) => (
              <span
                key={label}
                title={`${label}: ${color}`}
                className="size-4 rounded-full border border-black/15"
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="design-customize-screen"
            disabled={disabled}
            onClick={handleCustomizeInherited}
            className="mt-3 w-full gap-1.5"
          >
            <Pencil className="size-3.5" />
            Customize this screen
          </Button>
        </div>
      ) : (
        <>
          <DesignPreviewCard
            backgroundColor={displayedBackground}
            fontColor={displayedFont}
            theme={displayedTheme}
          />

          <div
            role="tablist"
            aria-label="Form design sections"
            className="mb-4 grid grid-cols-3 gap-1 rounded-lg border bg-emphasis/60 p-1"
          >
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "min-h-8 rounded-md px-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  activeTab === tab.id
                    ? "bg-background font-semibold text-foreground shadow-sm ring-1 ring-foreground/10"
                    : "font-medium text-muted-foreground hover:bg-background/50 hover:text-foreground",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === "theme" && (
            <div className="space-y-2">
              <ThemePresetPicker
                theme={draft.theme}
                backgroundColor={draft.backgroundColor}
                fontColor={draft.fontColor}
                isDefaultScreen={isDefaultScreen}
                disabled={disabled}
                onSelect={handlePresetSelect}
              />
              <BrandModeControl
                brandColor={draft.theme.brandColor}
                disabled={disabled}
                onApply={handleBrandColorApply}
              />
            </div>
          )}

          {activeTab === "colors" && (
            <div className="space-y-3.5">
              <DesignColorField
                label="Background color"
                testId="design-color-backgroundColor"
                value={draft.backgroundColor}
                fallbackValue={DEFAULT_FORM_DESIGN.backgroundColor}
                disabled={disabled}
                onChange={(value) =>
                  updateSurfaceColor("backgroundColor", value)
                }
              />
              <DesignColorField
                label="Font color"
                testId="design-color-fontColor"
                value={draft.fontColor}
                fallbackValue={DEFAULT_FORM_DESIGN.fontColor}
                disabled={disabled}
                onChange={(value) => updateSurfaceColor("fontColor", value)}
                warning={fontWarning}
              />
              <DesignColorField
                label="Button color"
                testId="design-color-buttonColor"
                value={draft.theme.buttonColor}
                fallbackValue={DEFAULT_THEME_COLORS.buttonColor}
                disabled={disabled}
                onChange={(value) => updateThemeColor("buttonColor", value)}
              />
              <DesignColorField
                label="Button text color"
                testId="design-color-buttonTextColor"
                value={draft.theme.buttonTextColor}
                fallbackValue={DEFAULT_THEME_COLORS.buttonTextColor}
                disabled={disabled}
                onChange={(value) => updateThemeColor("buttonTextColor", value)}
                warning={buttonWarning}
              />
              <DesignColorField
                label="Accent color"
                testId="design-color-accentColor"
                value={draft.theme.accentColor}
                fallbackValue={DEFAULT_THEME_COLORS.accentColor}
                disabled={disabled}
                onChange={(value) => updateThemeColor("accentColor", value)}
              />
              <p className="pt-1 text-[11px] leading-4 text-muted-foreground">
                Accent styles chips, rating, progress and focus rings. Chip text
                picks black or white automatically
                {draft.theme.accentColor
                  ? ` (${getReadableTextColor(draft.theme.accentColor)}).`
                  : "."}
              </p>
            </div>
          )}

          {activeTab === "shape" && (
            <div className="grid grid-cols-2 gap-2">
              {RADIUS_OPTIONS.map((option) => {
                const active = draft.theme.cornerRadius === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    data-testid={`design-radius-${option.value}`}
                    aria-pressed={active}
                    disabled={disabled}
                    onClick={() =>
                      onChangeDraft((current) => ({
                        ...current,
                        useDefaultDesign: false,
                        theme: {
                          ...current.theme,
                          cornerRadius: option.value,
                        },
                      }))
                    }
                    className={cn(
                      "flex min-h-[72px] flex-col items-center justify-center gap-2 rounded-lg border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60",
                      active
                        ? "border-foreground/40 bg-muted/30 ring-1 ring-foreground/25"
                        : "border-border hover:border-foreground/25",
                    )}
                  >
                    <span
                      className="size-8 border-2 border-foreground/70"
                      style={{
                        borderRadius: getPreviewRadius(option.value, "6px"),
                      }}
                    />
                    <span className="flex items-center gap-1">
                      {option.label}
                      {active && <Check className="size-3" />}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <p className="mt-6 flex items-start gap-1.5 text-[11px] leading-4 text-muted-foreground">
            <Sparkles className="mt-0.5 size-3 shrink-0" />
            Preview updates as you edit. Save design to keep it, then publish
            when ready.
          </p>
        </>
      )}
    </div>
  );
}
