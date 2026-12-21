"use client";

import { parseDate } from "chrono-node"; // You'll need to install this package
import type { Locale } from "date-fns";
import { enUS, hi as hindiLocale } from "date-fns/locale";
import { CalendarIcon } from "lucide-react";
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { rangeContainsModifiers } from "react-day-picker";
import { cn } from "../lib/utils";
import { TimePicker } from "./timePicker/timePicker";
import { Button } from "./ui/button";
import { Calendar, type CalendarProps } from "./ui/calendar";
import { Input } from "./ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

export type DatePickerLabels = {
  placeholder: string;
  inputPlaceholder: string;
  unavailable: string;
  unknownFormat: string;
  invalidFormat: string;
  confirm: string;
};

export const DEFAULT_DATE_PICKER_LABELS: DatePickerLabels = {
  placeholder: "Pick a date",
  inputPlaceholder: "Type here: today, next week ...",
  unavailable: "Selected date is not available",
  unknownFormat: "Couldn't understand that date format",
  invalidFormat: "Invalid date format",
  confirm: "Confirm Date",
};

/**
 * Map a supported form language to its date-fns locale. Kept in the UI package
 * so the web app does not need its own `date-fns` dependency.
 */
export function getDatePickerLocale(language: string): Locale | undefined {
  if (language === "hi") return hindiLocale;
  if (language === "en") return enUS;
  return undefined;
}

type DatePickerProps = CalendarProps & {
  onSelect?: (selectedDate: Date | undefined) => void;
  defaultDate?: Date;
  className?: HTMLDivElement["className"];
  inputClassName?: string;
  confirmButtonClassName?: string;
  contentStyle?: CSSProperties;
  placeholder?: string;
  showTimePicker?: boolean;
  /** date-fns locale for the calendar (month and weekday names). */
  locale?: Locale;
  /** BCP-47 tag for the selected-date formatters, e.g. `hi-IN`. */
  localeTag?: string;
  labels?: Partial<DatePickerLabels>;
};

export function DatePicker({
  onSelect,
  defaultDate,
  className,
  inputClassName,
  confirmButtonClassName,
  contentStyle,
  placeholder,
  showTimePicker = false,
  locale,
  localeTag = "en-US",
  labels: labelOverrides,
  ...calenderProps
}: DatePickerProps) {
  const labels = useMemo(
    () => ({ ...DEFAULT_DATE_PICKER_LABELS, ...labelOverrides }),
    [labelOverrides],
  );
  const [error, setError] = useState<string | null>(null);

  const [date, setDate] = useState<Date | undefined>(defaultDate);
  const [open, setOpen] = useState(false);
  const [inputText, setInputText] = useState("");

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Use useCallback to ensure function reference stays stable
  const parseInputDate = useCallback(
    (text: string) => {
      if (!text.trim()) return;
      setError(null); // Clear previous errors

      try {
        // Parse natural language date using chrono-node
        const parsedDate = parseDate(text);

        if (parsedDate) {
          // Check if the parsed date is within allowed range
          if (calenderProps.disabled) {
            const matcher = calenderProps.disabled;

            // Create a "range" that's just the single day
            const dateRange = {
              from: new Date(
                parsedDate.getFullYear(),
                parsedDate.getMonth(),
                parsedDate.getDate(),
              ),
              to: new Date(
                parsedDate.getFullYear(),
                parsedDate.getMonth(),
                parsedDate.getDate(),
              ),
            };

            // If the date is in the disabled range, it's invalid
            if (rangeContainsModifiers(dateRange, matcher)) {
              setError(labels.unavailable);
              return false;
            }
          }

          // Date is valid, set it
          setDate(parsedDate);
          return true;
        }

        setError(labels.unknownFormat);
      } catch (error) {
        console.error("Failed to parse date", error);
        setError(labels.invalidFormat);
      }

      return false;
    },
    [calenderProps.disabled, labels],
  );

  // Ensure cleanup when component unmounts
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  // Handle debounced input changes
  useEffect(() => {
    // Don't try to parse empty input
    if (!inputText.trim()) return;

    // Clear previous timer if input changes before timeout completes
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    // Set new timer
    debounceTimerRef.current = setTimeout(() => {
      parseInputDate(inputText);
    }, 500);
  }, [inputText, parseInputDate]);

  const handleCalendarSelect = (selectedDate: Date | undefined) => {
    setError(null);
    setInputText("");

    // Preserve the time values when selecting a new date
    if (selectedDate && date) {
      // Create a new date with the selected date but keep the existing time
      const newDate = new Date(selectedDate);
      newDate.setHours(date.getHours(), date.getMinutes(), date.getSeconds());
      setDate(newDate);
    } else {
      setDate(selectedDate);
    }
  };

  // Add a new function to handle confirm button click
  const handleConfirmDate = () => {
    if (date) {
      onSelect?.(date);
      setOpen(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputText(e.target.value);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      const success = parseInputDate(inputText);
      if (success) {
        setInputText(""); // Clear input after successful parsing
      }
    }
  };

  // Function to update date with time values
  const handleTimeChange = (newDate: Date | undefined) => {
    setDate(newDate);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={cn(
            "w-full justify-start text-left font-normal overflow-hidden",
            !date && "text-muted-foreground",
            className,
          )}
        >
          <CalendarIcon className="mr-2 h-4 w-4" />
          {date ? (
            <span>
              {showTimePicker
                ? formatDateTime(date.toISOString(), localeTag)
                : formatDate(date.toISOString(), localeTag)}
            </span>
          ) : (
            <span>{placeholder ?? labels.placeholder}</span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto space-y-4" style={contentStyle}>
        <div>
          <Input
            value={inputText}
            onChange={handleInputChange}
            onKeyDown={handleInputKeyDown}
            placeholder={labels.inputPlaceholder}
            className={inputClassName}
          />
          {error && <p className="text-sm text-destructive mt-1">{error}</p>}
        </div>
        <Calendar
          {...calenderProps}
          locale={locale}
          mode="single"
          selected={date}
          onSelect={handleCalendarSelect}
          autoFocus={!showTimePicker || !date}
        />
        {showTimePicker && date && (
          <div className="pt-4 border-t">
            <TimePicker date={date} setDate={handleTimeChange} />
          </div>
        )}
        {date && (
          <Button
            onClick={handleConfirmDate}
            className={cn("w-full", confirmButtonClassName)}
            disabled={Boolean(error && error.trim() !== "")}
          >
            {labels.confirm}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}

export function formatDate(
  input: string | number,
  localeTag = "en-US",
): string {
  const date = new Date(input);
  return date.toLocaleDateString(localeTag, {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDateTime(
  input: string | number,
  localeTag = "en-US",
): string {
  const date = new Date(input);
  return date.toLocaleString(localeTag, {
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}
