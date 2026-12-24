"use client";

import { cn } from "@/lib/utils";
import {
  DEFAULT_PHONE_COUNTRY,
  formatInternationalPhoneFromParts,
  formatNationalPhoneDigits,
  getPhoneCountry,
  getPhoneCountryCodeFromLocales,
  getPhoneCountryPlaceholder,
  splitPhoneValueIntoCountryAndDigits,
} from "@convoform/db/src/schema";
import { Popover, PopoverContent, PopoverTrigger } from "@convoform/ui";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useFormContext } from "../formContext";
import { getCornerRadiusClass } from "../formDesignStyles";
import { PhoneCountryPickerPanel } from "./phoneCountryPickerPanel";

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
};

const ERROR_TEXT_CLASS = "text-xs font-medium text-red-600";

export function PhoneCountryInput({
  id,
  label,
  value,
  onChange,
  error,
}: Props) {
  const { t, currentFormDesign } = useFormContext();
  const theme = currentFormDesign.theme;
  const [state, setState] = useState(() =>
    splitPhoneValueIntoCountryAndDigits(value, DEFAULT_PHONE_COUNTRY.code),
  );
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastEmittedValueRef = useRef(value);
  const countryCodeRef = useRef(state.countryCode);
  const hasEditedRef = useRef(false);
  const returnFocusToInputRef = useRef(false);

  const { countryCode, nationalDigits } = state;
  const country = getPhoneCountry(countryCode) ?? DEFAULT_PHONE_COUNTRY;
  const errorId = `${id}-error`;

  useEffect(() => {
    countryCodeRef.current = countryCode;
  }, [countryCode]);

  // Use the respondent's locale for the initial country when the draft is
  // empty; SSR starts with the default country to keep hydration stable.
  useEffect(() => {
    if (hasEditedRef.current || value.trim()) return;

    const locales =
      navigator.languages && navigator.languages.length > 0
        ? navigator.languages
        : [navigator.language];
    const detected = getPhoneCountryCodeFromLocales(
      locales,
      countryCodeRef.current,
    );
    if (detected !== countryCodeRef.current) {
      countryCodeRef.current = detected;
      setState((current) => ({ ...current, countryCode: detected }));
    }
    // Intentionally only on mount; later edits keep the chosen country.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load externally changed drafts (editing an entry, reset after save).
  useEffect(() => {
    if (value === lastEmittedValueRef.current) return;
    lastEmittedValueRef.current = value;
    const next = splitPhoneValueIntoCountryAndDigits(
      value,
      countryCodeRef.current,
    );
    countryCodeRef.current = next.countryCode;
    setState(next);
  }, [value]);

  const commitValue = (next: {
    countryCode: string;
    nationalDigits: string;
  }) => {
    countryCodeRef.current = next.countryCode;
    setState(next);
    const nextValue = formatInternationalPhoneFromParts(
      next.countryCode,
      next.nationalDigits,
    );
    lastEmittedValueRef.current = nextValue;
    onChange(nextValue);
  };

  const handleCountrySelect = (nextCountryCode: string) => {
    hasEditedRef.current = true;
    returnFocusToInputRef.current = true;
    commitValue({ countryCode: nextCountryCode, nationalDigits });
    setOpen(false);
  };

  const handleInputChange = (raw: string) => {
    hasEditedRef.current = true;

    if (raw.trim().startsWith("+")) {
      const parsed = splitPhoneValueIntoCountryAndDigits(
        raw,
        countryCodeRef.current,
      );
      commitValue(parsed);
      return;
    }

    commitValue({
      countryCode: countryCodeRef.current,
      nationalDigits: raw.replace(/\D/g, ""),
    });
  };

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </label>

      <div
        className={cn(
          "flex h-10 w-full items-stretch overflow-hidden border bg-card text-sm transition-[border-color,box-shadow] focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-offset-background",
          getCornerRadiusClass(theme) ?? "rounded-md",
          error
            ? "border-destructive focus-within:ring-destructive"
            : cn(
                "border-muted-foreground focus-within:ring-ring",
                theme?.accentColor &&
                  "focus-within:ring-[color:var(--cf-accent,hsl(var(--ring)))]",
              ),
        )}
      >
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={t("group.phone.countryAria", {
                country: `${country.name} +${country.dialCode}`,
              })}
              className="flex shrink-0 items-center gap-1.5 border-r border-border px-2.5 text-sm transition-colors hover:bg-emphasis/60 focus-visible:bg-emphasis/60 focus-visible:outline-hidden data-[state=open]:bg-emphasis/60"
            >
              <span aria-hidden className="text-base leading-none">
                {country.flag}
              </span>
              <span className="font-medium tabular-nums">
                +{country.dialCode}
              </span>
              <ChevronDown
                aria-hidden
                className="size-3.5 text-muted-foreground"
              />
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            sideOffset={6}
            collisionPadding={12}
            className="w-[min(320px,calc(100vw-24px))] overflow-hidden rounded-xl border border-border bg-popover p-0 shadow-xl outline-hidden"
            onCloseAutoFocus={(event) => {
              if (returnFocusToInputRef.current) {
                event.preventDefault();
                returnFocusToInputRef.current = false;
                inputRef.current?.focus();
              }
            }}
          >
            <PhoneCountryPickerPanel
              selectedCode={countryCode}
              onSelect={handleCountrySelect}
              onClose={() => setOpen(false)}
            />
          </PopoverContent>
        </Popover>

        <input
          ref={inputRef}
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder={getPhoneCountryPlaceholder(country.code)}
          value={formatNationalPhoneDigits(countryCode, nationalDigits)}
          onChange={(event) => handleInputChange(event.target.value)}
          aria-invalid={Boolean(error)}
          aria-required="true"
          aria-describedby={error ? errorId : undefined}
          className="min-w-0 flex-1 border-0 bg-transparent px-2.5 py-0 text-base text-foreground shadow-none ring-0 outline-hidden placeholder:text-muted-foreground focus:border-transparent focus:outline-hidden focus:ring-0 focus:shadow-none sm:text-sm"
        />
      </div>

      {error && (
        <p id={errorId} className={ERROR_TEXT_CLASS}>
          {error}
        </p>
      )}
    </div>
  );
}
