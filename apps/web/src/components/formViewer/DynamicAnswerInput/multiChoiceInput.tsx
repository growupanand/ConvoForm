"use client";

import { DURATION, EASE, SCALE } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { MultipleChoiceInputConfigSchema } from "@convoform/db/src/schema";
import { getOptionKey } from "@convoform/db/src/schema";
import { Button, Checkbox, Input } from "@convoform/ui";
import { type Variants, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { useFormContext } from "../formContext";
import {
  getAccentCheckboxClasses,
  getBoxedInputClasses,
  getMultiChoiceChipClasses,
  getPrimaryButtonClasses,
  getSingleChoiceChipClasses,
} from "../formDesignStyles";
import type { InputProps } from "./";

type Props = InputProps & {
  inputConfiguration: MultipleChoiceInputConfigSchema;
};

const choiceButtonAnimationVariants: Variants = {
  initial: { opacity: 0, scale: SCALE.large },
  animate: (index: number) => ({
    opacity: 1,
    scale: 1,
    transition: {
      duration: DURATION.fast,
      ease: EASE.bounce,
      delay: Math.min(index, 3) * DURATION.stagger,
    },
  }),
};

export function MultiChoiceInput({
  inputConfiguration,
  submitAnswer,
  currentField,
}: Readonly<Props>) {
  const { t, resolveField, currentFormDesign } = useFormContext();
  const shouldReduceMotion = useReducedMotion();
  const theme = currentFormDesign.theme;
  const allowMultiple = inputConfiguration.allowMultiple;
  const [otherValue, setOtherValue] = useState("");
  const [selectedOptionKeys, setSelectedOptionKeys] = useState<string[]>([]);
  const [showOtherInput, setShowOtherInput] = useState(false);

  const resolvedField = currentField ? resolveField(currentField) : undefined;
  const otherPlaceholder =
    resolvedField?.placeholder || t("ask.choice.specifyPlaceholder");

  const getOptionLabel = (option: { id?: string; value: string }) =>
    resolvedField?.options[getOptionKey(option)] ?? option.value;

  const getOptionValue = (optionKey: string) =>
    inputConfiguration.options.find(
      (option) => getOptionKey(option) === optionKey,
    )?.value ?? optionKey;

  // Handle option selection
  const handleOptionSelect = (option: {
    id?: string;
    value: string;
    isOther?: boolean;
  }) => {
    const optionKey = getOptionKey(option);
    let newSelectedOptions: string[];

    if (allowMultiple) {
      // For checkbox-style questions
      if (selectedOptionKeys.includes(optionKey)) {
        // Remove option if already selected
        newSelectedOptions = selectedOptionKeys.filter(
          (key) => key !== optionKey,
        );
      } else {
        // Add option to selection
        newSelectedOptions = [...selectedOptionKeys, optionKey];
      }
    } else {
      // For radio-style questions, just set the single selection
      newSelectedOptions = [optionKey];
    }

    setSelectedOptionKeys(newSelectedOptions);
    setShowOtherInput(option.isOther || false);

    // Submit immediately if it's not an "Other" option
    if (!option.isOther && !allowMultiple) {
      submitAnswer(option.value);
    }
  };

  // Submit the "Other" option value
  const confirmSubmit = () => {
    if (showOtherInput && !otherValue) {
      return;
    }

    if (allowMultiple) {
      if (!selectedOptionKeys.length) {
        return;
      }

      // Selected labels are display-only; the stored answer is always the
      // default-language option value.
      submitAnswer(
        selectedOptionKeys.map((key) => getOptionValue(key)).join(", "),
      );
      return;
    }

    submitAnswer(otherValue);
  };

  const getSubmitButtonDisabled = () => {
    if (showOtherInput) {
      return !otherValue;
    }
    if (allowMultiple) {
      return selectedOptionKeys.length === 0;
    }
    return false;
  };

  return (
    <div>
      <div className="grid gap-6 lg:grid-cols-2 lg:gap-x-10">
        {inputConfiguration.options.map((option, index) => {
          const optionKey = getOptionKey(option);

          return (
            <motion.span
              variants={choiceButtonAnimationVariants}
              key={optionKey}
              initial={shouldReduceMotion ? false : "initial"}
              animate="animate"
              custom={index}
            >
              <Button
                className={cn(
                  "cursor-pointer flex items-center gap-x-2 w-full font-medium text-xl h-auto py-3 px-4 justify-start relative",
                  ...(allowMultiple
                    ? getMultiChoiceChipClasses(theme)
                    : getSingleChoiceChipClasses(theme)),
                )}
                type="button"
                variant={allowMultiple ? "outline" : "secondary"}
                onClick={() => handleOptionSelect(option)}
                asChild
              >
                <div className="w-full">
                  {allowMultiple && (
                    <Checkbox
                      checked={selectedOptionKeys.includes(optionKey)}
                      id={`option-${optionKey}`}
                      className={cn(
                        "h-5 w-5 absolute left-4 top-1/2 -translate-y-1/2",
                        ...getAccentCheckboxClasses(theme),
                      )}
                      // Remove the onCheckedChange handler
                    />
                  )}
                  <span
                    className={`block text-wrap ${allowMultiple ? "pl-8" : ""}`}
                  >
                    {getOptionLabel(option)}
                  </span>
                </div>
              </Button>
            </motion.span>
          );
        })}
      </div>

      <div className="mt-10 space-y-4">
        {showOtherInput && (
          <Input
            type="text"
            placeholder={otherPlaceholder}
            value={otherValue}
            onChange={(e) => setOtherValue(e.target.value)}
            className={cn("w-full mb-2", ...getBoxedInputClasses(theme))}
            autoFocus
          />
        )}
        <div className="flex justify-end">
          {(showOtherInput || allowMultiple) && (
            <Button
              className={cn(
                "max-lg:w-full h-auto py-4",
                ...getPrimaryButtonClasses(theme),
              )}
              onClick={confirmSubmit}
              disabled={getSubmitButtonDisabled()}
            >
              {t("ask.choice.confirm")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
