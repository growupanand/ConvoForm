"use client";

import { createNumberFieldMessages } from "@convoform/common";
import {
  NUMBER_INPUT_MAX_LENGTH,
  type NumberInputConfigSchema,
  canDecreaseNumber,
  canIncreaseNumber,
  formatNumberValue,
  formatNumberWithAffixes,
  getLanguageDateLocale,
  getNumberSampleAnswer,
  getNumberSliderValue,
  getNumberStep,
  isAllowedNumberDraft,
  normalizeNumberPastedText,
  normalizeNumberTyping,
  parseNumberDraft,
  stepNumberValue,
  toggleNumberSignText,
  validateNumberAnswer,
} from "@convoform/db/src/schema";
import { Button, Form, FormField, FormItem } from "@convoform/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { Minus, Plus } from "lucide-react";
import {
  type CSSProperties,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { useForm } from "react-hook-form";
import { z } from "zod/v4";

import { useErrorShake } from "@/hooks/use-error-shake";
import { BELOW_LG_QUERY, useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";
import { useFormContext } from "../formContext";
import {
  getAccentFocusClass,
  getBoxedInputClasses,
  getPrimaryButtonClasses,
} from "../formDesignStyles";
import type { InputProps } from "./";

type Props = InputProps & {
  inputConfiguration: NumberInputConfigSchema;
};

/** Keep affixes at the same scale as the value while fitting the dial column. */
function getNumberDisplaySizeClass(totalLength: number) {
  if (totalLength <= 4) return "text-6xl sm:text-7xl";
  if (totalLength <= 6) return "text-5xl sm:text-7xl";
  if (totalLength <= 8) return "text-4xl sm:text-6xl";
  if (totalLength <= 10) return "text-3xl sm:text-6xl";
  if (totalLength <= 14) return "text-2xl sm:text-5xl";
  return "text-2xl sm:text-4xl";
}

function renderSubtleNumber(previousText: string, currentText: string) {
  const sameLength = previousText.length === currentText.length;

  return currentText.split("").map((character, index) => {
    if (sameLength && previousText[index] === character) {
      return character;
    }

    return (
      // biome-ignore lint/suspicious/noArrayIndexKey: digit slots are positional and the group remounts on each change
      <span key={index} className="t-subtle-slot">
        {sameLength && (
          <span className="t-subtle-old" aria-hidden="true">
            {previousText[index]}
          </span>
        )}
        <span className="t-subtle-new">{character}</span>
      </span>
    );
  });
}

function createFormSchema(
  config: NumberInputConfigSchema,
  messages: ReturnType<typeof createNumberFieldMessages>,
) {
  return z
    .object({
      answer: z.string(),
    })
    .superRefine(({ answer }, ctx) => {
      const result = validateNumberAnswer(answer, config);
      if (!result.isValid) {
        ctx.addIssue({
          code: "custom",
          path: ["answer"],
          message: messages.error(result.errorCode, {
            min: config.min,
            max: config.max,
          }),
        });
      }
    });
}

export function NumberInput({
  submitAnswer,
  inputConfiguration,
  currentField,
}: Readonly<Props>) {
  const {
    t,
    translator,
    resolveField,
    currentFormDesign,
    previewMode,
    language,
  } = useFormContext();
  const theme = currentFormDesign.theme;
  const isDesignPreview = previewMode === "design";
  const [isMobile] = useMediaQuery(BELOW_LG_QUERY);
  const resolvedField = currentField ? resolveField(currentField) : undefined;
  const errorId = useId();
  const descriptionId = useId();
  const hintId = useId();

  const config = useMemo<NumberInputConfigSchema>(
    () => ({
      ...inputConfiguration,
      allowDecimals: inputConfiguration.allowDecimals ?? false,
      showSlider: inputConfiguration.showSlider ?? false,
    }),
    [inputConfiguration],
  );
  const messages = useMemo(
    () => createNumberFieldMessages(translator),
    [translator],
  );
  const formSchema = useMemo(
    () => createFormSchema(config, messages),
    [config, messages],
  );

  const formHook = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: {
      answer: "",
    },
    mode: "onBlur",
    reValidateMode: "onBlur",
  });

  const answerText = formHook.watch("answer");
  const errorMessage = formHook.formState.errors.answer?.message;
  const shakeRef = useErrorShake<HTMLDivElement>(
    errorMessage,
    formHook.formState.submitCount,
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const [subtleTransition, setSubtleTransition] = useState({
    from: answerText,
    to: answerText,
  });

  if (subtleTransition.to !== answerText) {
    setSubtleTransition({ from: subtleTransition.to, to: answerText });
  }

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const placeholder =
    resolvedField?.placeholder?.trim() || t("number.placeholder");
  const fieldLabel =
    resolvedField?.fieldName?.trim() || t("number.placeholder");
  const prefix = (resolvedField?.prefix ?? config.prefix ?? "").trim();
  const suffix = (resolvedField?.suffix ?? config.suffix ?? "").trim();
  const step = getNumberStep(config);
  const min = config.min;
  const max = config.max;
  const showSlider =
    Boolean(config.showSlider) &&
    min !== undefined &&
    max !== undefined &&
    min < max;
  const negativesAllowed = min === undefined || min < 0;
  const numericDraft = parseNumberDraft(answerText, config);
  const canDecrease = canDecreaseNumber(numericDraft, config);
  const canIncrease = canIncreaseNumber(numericDraft, config);
  const sliderValue = getNumberSliderValue(numericDraft, config);
  const sliderPercent =
    min !== undefined && max !== undefined && max > min
      ? ((sliderValue - min) / (max - min)) * 100
      : 0;
  const numberLocale = getLanguageDateLocale(language);
  const hasValue = answerText.length > 0;
  const displayLength = Math.max(
    2,
    prefix.length + answerText.length + suffix.length,
  );
  const valueSizeClass = getNumberDisplaySizeClass(displayLength);
  const affixSizeClass = hasValue ? valueSizeClass : "text-2xl sm:text-3xl";
  const affixColorClass = hasValue
    ? "text-foreground"
    : "text-muted-foreground/60";
  const inputWidth = hasValue ? `${Math.max(2, answerText.length)}ch` : "100%";
  const subtleAnimating = subtleTransition.from !== subtleTransition.to;
  const previousSubtleNumber = parseNumberDraft(subtleTransition.from, config);
  const nextSubtleNumber = parseNumberDraft(subtleTransition.to, config);
  const subtleDirection =
    previousSubtleNumber !== null && nextSubtleNumber !== null
      ? nextSubtleNumber >= previousSubtleNumber
        ? 1
        : -1
      : 1;

  const affixDescription = [
    prefix ? t("number.prefixDescription", { prefix }) : null,
    suffix ? t("number.suffixDescription", { suffix }) : null,
  ]
    .filter(Boolean)
    .join(" ");

  const hintVisible = !isMobile && !errorMessage;
  const describedBy = [
    affixDescription ? descriptionId : null,
    hintVisible ? hintId : null,
    errorMessage ? errorId : null,
  ]
    .filter(Boolean)
    .join(" ");

  const submitPreviewAnswer = async (answer: string) => {
    await submitAnswer(answer);
    formHook.reset();
    formHook.setFocus("answer");
  };

  const handleFormSubmit = async (formData: { answer: string }) => {
    const result = validateNumberAnswer(formData.answer, config);
    if (!result.isValid) return;
    await submitPreviewAnswer(result.answer);
  };

  const handleInvalidSubmit = () => {
    // Design preview advances locally with a valid sample value, like text.
    if (isDesignPreview) {
      void submitPreviewAnswer(getNumberSampleAnswer(config));
    }
  };

  const submitForm = formHook.handleSubmit(
    handleFormSubmit,
    handleInvalidSubmit,
  );

  const handleStep = (direction: 1 | -1) => {
    const nextValue = stepNumberValue(numericDraft, direction, config);
    const nextText = formatNumberValue(nextValue, config);
    formHook.setValue("answer", nextText, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const handleSignToggle = () => {
    const nextText = toggleNumberSignText(answerText);
    formHook.setValue("answer", nextText, { shouldDirty: true });
    formHook.clearErrors("answer");
    formHook.setFocus("answer");
  };

  const handleSliderChange = (rawValue: string) => {
    const value = Number(rawValue);
    if (!Number.isFinite(value)) return;
    formHook.setValue("answer", formatNumberValue(value, config), {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  return (
    <Form {...formHook}>
      <form
        onSubmit={(event) => void submitForm(event)}
        noValidate
        className="w-full"
      >
        <FormField
          control={formHook.control}
          name="answer"
          render={({ field }) => (
            <FormItem
              className={cn(
                "t-input-wrap space-y-2",
                errorMessage && "is-error",
              )}
            >
              <div
                ref={shakeRef}
                className={cn(
                  "t-input grid grid-cols-[64px_minmax(0,1fr)_64px] items-center gap-3 sm:grid-cols-[80px_minmax(0,1fr)_80px] sm:gap-5",
                  errorMessage && "is-error",
                )}
              >
                <div className="col-start-2 row-start-1 flex min-w-0 flex-col items-center">
                  <div className="flex w-full min-w-0 items-center justify-center gap-2">
                    {negativesAllowed && (
                      <button
                        type="button"
                        tabIndex={-1}
                        aria-label={t("number.toggleSign")}
                        aria-pressed={answerText.trim().startsWith("-")}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={handleSignToggle}
                        className={cn(
                          "flex size-11 shrink-0 items-center justify-center rounded-full border border-input bg-background text-lg font-semibold text-muted-foreground shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:bg-muted hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                          getAccentFocusClass(theme),
                        )}
                      >
                        ±
                      </button>
                    )}

                    <div
                      className={cn(
                        "flex min-w-0 max-w-full items-baseline justify-center gap-0.5 rounded-xl px-2 py-1 focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background sm:gap-1",
                        hasValue ? "w-auto" : "flex-1",
                        theme?.accentColor &&
                          "focus-within:ring-[color:var(--cf-accent,hsl(var(--ring)))]",
                      )}
                    >
                      {prefix && (
                        <span
                          aria-hidden="true"
                          className={cn(
                            "shrink-0 select-none font-semibold leading-none tracking-[-0.04em]",
                            affixSizeClass,
                            affixColorClass,
                          )}
                        >
                          {prefix}
                        </span>
                      )}

                      <div
                        className={cn(
                          "relative min-w-0 max-w-full items-baseline justify-center",
                          hasValue ? "inline-flex" : "flex flex-1",
                        )}
                      >
                        <input
                          ref={(element) => {
                            field.ref(element);
                            inputRef.current = element;
                          }}
                          name={field.name}
                          type="text"
                          inputMode={
                            config.allowDecimals ? "decimal" : "numeric"
                          }
                          autoComplete="off"
                          enterKeyHint="send"
                          maxLength={NUMBER_INPUT_MAX_LENGTH}
                          value={field.value}
                          placeholder={placeholder}
                          aria-label={fieldLabel}
                          aria-invalid={Boolean(errorMessage)}
                          aria-required="true"
                          aria-describedby={describedBy || undefined}
                          style={{ width: inputWidth, outline: "none" }}
                          className={cn(
                            "relative z-10 min-w-0 max-w-full appearance-none border-0 bg-transparent px-0 text-center font-semibold leading-none tracking-[-0.04em] tabular-nums text-transparent caret-foreground outline-0 selection:bg-primary/20 placeholder:text-2xl placeholder:font-medium placeholder:tracking-normal placeholder:text-muted-foreground/50 focus:outline-hidden focus-visible:outline-hidden sm:placeholder:text-3xl",
                            valueSizeClass,
                          )}
                          onChange={(event) => {
                            if (
                              !isAllowedNumberDraft(event.target.value, config)
                            ) {
                              event.currentTarget.value = field.value;
                              return;
                            }
                            field.onChange(
                              normalizeNumberTyping(event.target.value, config),
                            );
                            if (formHook.formState.errors.answer) {
                              formHook.clearErrors("answer");
                            }
                          }}
                          onBlur={() => {
                            field.onBlur();
                            void formHook.trigger("answer");
                          }}
                          onPaste={(event) => {
                            const pasted = event.clipboardData.getData("text");
                            if (!pasted) return;
                            event.preventDefault();
                            const input = event.currentTarget;
                            const start =
                              input.selectionStart ?? field.value.length;
                            const end = input.selectionEnd ?? start;
                            const combined = `${field.value.slice(0, start)}${pasted}${field.value.slice(end)}`;
                            const normalizedPaste = normalizeNumberPastedText(
                              combined,
                              config,
                            );
                            if (
                              !isAllowedNumberDraft(normalizedPaste, config)
                            ) {
                              return;
                            }
                            field.onChange(
                              normalizeNumberTyping(normalizedPaste, config),
                            );
                            if (formHook.formState.errors.answer) {
                              formHook.clearErrors("answer");
                            }
                          }}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              if (event.nativeEvent.isComposing) return;
                              event.preventDefault();
                              void submitForm();
                              return;
                            }

                            if (
                              event.key === "ArrowUp" ||
                              event.key === "ArrowDown"
                            ) {
                              event.preventDefault();
                              handleStep(event.key === "ArrowUp" ? 1 : -1);
                            }
                          }}
                        />

                        {hasValue && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center"
                          >
                            <span
                              key={subtleTransition.to}
                              className={cn(
                                "t-subtle-number font-semibold leading-none tracking-[-0.04em] text-foreground",
                                valueSizeClass,
                                subtleAnimating && "is-animating",
                              )}
                              style={
                                {
                                  "--subtle-dir": subtleDirection,
                                } as CSSProperties
                              }
                            >
                              {renderSubtleNumber(
                                subtleTransition.from,
                                subtleTransition.to,
                              )}
                            </span>
                          </span>
                        )}
                      </div>

                      {suffix && (
                        <span
                          aria-hidden="true"
                          className={cn(
                            "shrink-0 select-none font-semibold leading-none tracking-[-0.04em]",
                            affixSizeClass,
                            affixColorClass,
                          )}
                        >
                          {suffix}
                        </span>
                      )}
                    </div>
                  </div>

                  <span className="mt-3 inline-flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                    <span className="size-1 rounded-full bg-muted-foreground/50" />
                    {t("number.tapHint")}
                  </span>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label={t("number.decrease")}
                  disabled={!canDecrease}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => handleStep(-1)}
                  className={cn(
                    "col-start-1 row-start-1 size-16 rounded-[22px] bg-background text-foreground shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:-translate-y-0.5 hover:border-foreground/30 hover:bg-muted active:translate-y-0 active:scale-95 disabled:pointer-events-none disabled:opacity-30 sm:size-20",
                    ...getBoxedInputClasses(theme),
                  )}
                >
                  <Minus className="size-6 sm:size-7" aria-hidden="true" />
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label={t("number.increase")}
                  disabled={!canIncrease}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => handleStep(1)}
                  className={cn(
                    "col-start-3 row-start-1 size-16 rounded-[22px] bg-background text-foreground shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:-translate-y-0.5 hover:border-foreground/30 hover:bg-muted active:translate-y-0 active:scale-95 disabled:pointer-events-none disabled:opacity-30 sm:size-20",
                    ...getBoxedInputClasses(theme),
                  )}
                >
                  <Plus className="size-6 sm:size-7" aria-hidden="true" />
                </Button>
              </div>

              {affixDescription && (
                <span id={descriptionId} className="sr-only">
                  {affixDescription}
                </span>
              )}

              {showSlider && (
                <div
                  className={cn(
                    "mx-auto mt-8 w-full max-w-[500px] rounded-2xl border border-input bg-card/60 px-4 py-3",
                    ...getBoxedInputClasses(theme),
                  )}
                >
                  <div className="relative h-8">
                    <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full border border-input/60 bg-muted">
                      <div
                        className="h-full rounded-full bg-[var(--cf-accent,hsl(var(--foreground)))] transition-[width] duration-300 ease-out motion-reduce:transition-none"
                        style={{ width: `${sliderPercent}%` }}
                      />
                    </div>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      step={step}
                      value={sliderValue}
                      onChange={(event) =>
                        handleSliderChange(event.target.value)
                      }
                      aria-label={t("number.sliderLabel")}
                      aria-valuetext={formatNumberWithAffixes(
                        sliderValue,
                        { prefix, suffix },
                        { locale: numberLocale },
                      )}
                      className="peer absolute inset-0 z-20 h-full w-full cursor-pointer opacity-0"
                    />
                    <div
                      className="pointer-events-none absolute top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[color:var(--cf-accent,hsl(var(--foreground)))] bg-background shadow-md transition-[left] duration-300 ease-out motion-reduce:transition-none peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background"
                      style={{ left: `${sliderPercent}%` }}
                    />
                  </div>
                  <div className="mt-1 flex justify-between text-[11px] font-medium tabular-nums text-muted-foreground">
                    <span>{min}</span>
                    <span>{max}</span>
                  </div>
                </div>
              )}

              <div className="mt-6 min-h-6 text-center">
                <p
                  id={errorId}
                  role="status"
                  aria-live="polite"
                  className="t-error-msg text-sm font-medium text-destructive-strong"
                >
                  {errorMessage ?? ""}
                </p>
                {hintVisible && (
                  <p
                    id={hintId}
                    className="text-sm italic text-muted-foreground"
                  >
                    {t("number.enterHint")}
                  </p>
                )}
              </div>

              <div className="mt-8 lg:hidden">
                <Button
                  type="submit"
                  size="lg"
                  className={cn(
                    "h-auto w-full rounded-lg py-2 text-xl font-medium",
                    ...getPrimaryButtonClasses(theme),
                  )}
                >
                  {t("number.answer")}
                </Button>
              </div>
            </FormItem>
          )}
        />
      </form>
    </Form>
  );
}
