"use client";

import { cn } from "@/lib/utils";
import {
  FORM_TONE_PRESET_OPTIONS,
  MAX_FORM_TONE_CUSTOM_TEXT_LENGTH,
  type updateFormSchema,
} from "@convoform/db/src/schema";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Label,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@convoform/ui";
import type { UseFormReturn } from "react-hook-form";
import type { z } from "zod/v4";

type Props = {
  formHook: UseFormReturn<z.infer<typeof updateFormSchema>>;
  isSavingForm: boolean;
};

export function ToneOfVoiceField({ formHook, isSavingForm }: Readonly<Props>) {
  const preset = formHook.watch("tone.preset") ?? "default";
  const customText = formHook.watch("tone.customText") ?? "";

  return (
    <div className="space-y-4" data-testid="tone-of-voice-setting">
      <FormField
        control={formHook.control}
        name="tone.preset"
        render={({ field }) => (
          <FormItem className="space-y-2">
            <FormLabel>Tone of voice</FormLabel>
            <FormDescription>
              How the AI sounds in questions and follow-ups. It never changes
              fields or validation.
            </FormDescription>
            <div
              role="group"
              aria-label="Tone of voice"
              className="flex flex-wrap gap-1.5 pt-1"
            >
              {FORM_TONE_PRESET_OPTIONS.map((option) => {
                const selected = (field.value ?? "default") === option.id;
                return (
                  <Tooltip key={option.id}>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-pressed={selected}
                        disabled={isSavingForm}
                        onClick={() => field.onChange(option.id)}
                        className={cn(
                          "h-8 rounded-full border px-3 text-xs font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed",
                          selected
                            ? "border-foreground/30 bg-foreground text-background"
                            : "border-border bg-card text-muted-foreground hover:border-foreground/25 hover:text-foreground disabled:opacity-60",
                        )}
                      >
                        {option.label}
                      </button>
                    </TooltipTrigger>
                    <TooltipContent
                      side="top"
                      className="max-w-64 space-y-1 px-3 py-2"
                    >
                      <p className="text-xs font-medium text-foreground">
                        {option.description}
                      </p>
                      {option.example && (
                        <p className="text-xs text-muted-foreground">
                          “{option.example}”
                        </p>
                      )}
                    </TooltipContent>
                  </Tooltip>
                );
              })}
            </div>
            <FormMessage />
          </FormItem>
        )}
      />

      {preset === "custom" && (
        <FormField
          control={formHook.control}
          name="tone.customText"
          render={({ field }) => (
            <FormItem>
              <Label
                htmlFor="custom-tone-input"
                className="text-xs font-medium text-muted-foreground"
              >
                Custom tone
              </Label>
              <FormControl>
                <Input
                  {...field}
                  id="custom-tone-input"
                  maxLength={MAX_FORM_TONE_CUSTOM_TEXT_LENGTH}
                  placeholder="e.g. Warm and encouraging, like a helpful coach"
                  disabled={isSavingForm}
                  className="h-9 bg-card"
                />
              </FormControl>
              <div className="flex items-start justify-between gap-3">
                <FormDescription className="text-xs leading-relaxed">
                  Style only. Can&apos;t override fields, validation or safety
                  rules.
                </FormDescription>
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                  {customText.length}/{MAX_FORM_TONE_CUSTOM_TEXT_LENGTH}
                </span>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
    </div>
  );
}
