"use client";
import { cn } from "@/lib/utils";
import { getLanguageDateLocale } from "@convoform/db/src/schema";
import {
  type DatePickerInputConfigSchema,
  restoreDateFields,
} from "@convoform/db/src/schema";
import {
  DatePicker,
  getDatePickerLocale,
} from "@convoform/ui/src/components/datePicker";
import type { Matcher } from "@convoform/ui/src/components/ui/calendar";
import { useMemo, useState } from "react";
import type { InputProps } from ".";
import { useFormContext } from "../formContext";
import {
  getBoxedInputClasses,
  getFormDesignCssVariables,
  getPrimaryButtonClasses,
} from "../formDesignStyles";

type Props = InputProps & {
  inputConfiguration: DatePickerInputConfigSchema;
};

export function DatePickerInput({
  submitAnswer,
  inputConfiguration,
}: Readonly<Props>) {
  const { language, t, currentFormDesign } = useFormContext();
  const theme = currentFormDesign.theme;
  const boxedInputClasses = getBoxedInputClasses(theme);

  const { inputConfiguration: parsedInputConfiguration } = restoreDateFields({
    inputConfiguration,
    inputType: "datePicker",
  });

  const { minDate, maxDate } =
    parsedInputConfiguration as DatePickerInputConfigSchema;

  const getDateSelectorRules = () => {
    if (!minDate && !maxDate) {
      return undefined;
    }

    const rules: Record<string, Date> = {};

    if (minDate) {
      rules.before = minDate;
    }

    if (maxDate) {
      rules.after = maxDate;
    }

    return rules as Matcher;
  };

  const labels = useMemo(
    () => ({
      placeholder: t("ask.date.placeholder"),
      inputPlaceholder: t("ask.date.inputPlaceholder"),
      unavailable: t("ask.date.unavailable"),
      unknownFormat: t("ask.date.unknown"),
      invalidFormat: t("ask.date.invalid"),
      confirm: t("ask.date.confirm"),
    }),
    [t],
  );

  const [date, setDate] = useState<Date>();

  const handleOnSelect = (selectedDate: Date | undefined) => {
    setDate(selectedDate);

    if (!selectedDate) {
      return;
    }

    submitAnswer(selectedDate.toISOString());
  };

  return (
    <DatePicker
      mode="single"
      selected={date}
      onSelect={handleOnSelect}
      disabled={getDateSelectorRules()}
      autoFocus
      required
      className={cn("lg:max-w-[280px]", ...boxedInputClasses)}
      inputClassName={cn(...boxedInputClasses)}
      confirmButtonClassName={cn(...getPrimaryButtonClasses(theme))}
      contentStyle={getFormDesignCssVariables(theme)}
      showTimePicker={inputConfiguration.includeTime}
      locale={getDatePickerLocale(language)}
      localeTag={getLanguageDateLocale(language)}
      labels={labels}
    />
  );
}
