"use client";

import { cn } from "@/lib/utils";
import {
  isValidHexColor,
  normalizeHexColor,
} from "@convoform/db/src/schema/formDesigns/contrast";
import { Input, Label } from "@convoform/ui";
import { AlertTriangle } from "lucide-react";
import { useEffect, useId, useState } from "react";

type Props = {
  label: string;
  value: string | null;
  /** Color shown in the swatch when the setting is on its default. */
  fallbackValue: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** Non-blocking contrast warning shown under this field. */
  warning?: string | null;
  hint?: string;
  testId?: string;
};

function toNativeColor(value: string): string {
  const normalized = normalizeHexColor(value);
  return /^#[0-9A-F]{6}$/.test(normalized) ? normalized : "#000000";
}

export function DesignColorField({
  label,
  value,
  fallbackValue,
  onChange,
  disabled,
  warning,
  hint,
  testId,
}: Readonly<Props>) {
  const inputId = useId();
  const warningId = useId();
  const displayValue = value ?? fallbackValue;
  const [textValue, setTextValue] = useState(displayValue);
  const isInvalid = textValue.length > 0 && !isValidHexColor(textValue);

  useEffect(() => {
    setTextValue((previous) =>
      previous.trim().toUpperCase() === displayValue.trim().toUpperCase()
        ? previous
        : displayValue,
    );
  }, [displayValue]);

  const handleTextChange = (next: string) => {
    setTextValue(next);
    // Wait for a full 6-digit value while typing so accepting #RGB does not
    // rewrite the field mid-keystroke.
    if (/^#[0-9A-F]{6}$/i.test(next.trim())) {
      onChange(normalizeHexColor(next));
    }
  };

  const handleTextBlur = () => {
    const trimmed = textValue.trim();
    if (!isValidHexColor(trimmed)) {
      setTextValue(displayValue);
      return;
    }

    const normalized = normalizeHexColor(trimmed);
    setTextValue(normalized);
    if (normalized !== normalizeHexColor(displayValue)) {
      onChange(normalized);
    }
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <Label
          htmlFor={inputId}
          className="text-[13px] font-normal text-foreground"
        >
          {label}
        </Label>
        <div className="flex shrink-0 items-center gap-1.5">
          {value == null && (
            <span className="text-[10px] text-muted-foreground">Default</span>
          )}
          <input
            type="color"
            aria-label={`${label} picker`}
            value={toNativeColor(displayValue)}
            disabled={disabled}
            onChange={(event) =>
              handleTextChange(event.target.value.toUpperCase())
            }
            className="size-7 shrink-0 cursor-pointer rounded-md border border-input bg-background p-0.5 disabled:cursor-not-allowed disabled:opacity-50"
          />
          <div className="w-[88px] shrink-0">
            <Input
              id={inputId}
              data-testid={testId}
              value={textValue}
              disabled={disabled}
              onChange={(event) => handleTextChange(event.target.value)}
              onBlur={handleTextBlur}
              aria-invalid={isInvalid}
              aria-describedby={warning ? warningId : undefined}
              spellCheck={false}
              autoComplete="off"
              className={cn(
                "h-8 px-2 font-mono text-[11px] uppercase tracking-wide",
                isInvalid &&
                  "border-destructive focus-visible:ring-destructive",
              )}
            />
          </div>
        </div>
      </div>
      {hint && !warning && (
        <p className="text-[11px] leading-4 text-muted-foreground">{hint}</p>
      )}
      {warning && (
        <p
          id={warningId}
          role="status"
          aria-live="polite"
          className="flex items-start gap-1.5 text-[11px] font-medium leading-4 text-amber-700"
        >
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
          {warning}
        </p>
      )}
    </div>
  );
}
