"use client";

import type { TextInputConfigSchema } from "@convoform/db/src/schema";
import { Button } from "@convoform/ui";
import { Form, FormControl, FormField, FormItem } from "@convoform/ui";
import { Textarea } from "@convoform/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod/v4";

import { useAutoHeightHook } from "@/hooks/auto-height-hook";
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
import { DynamicFormErrorMessage } from "./formErrorMessage";

type Props = InputProps & {
  inputConfiguration: TextInputConfigSchema;
};

const formSchema = z.object({
  answer: z.string().min(1).max(255),
});

export type FormData = z.infer<typeof formSchema>;

export function TextInput({
  submitAnswer,
  inputConfiguration,
  currentField,
}: Readonly<Props>) {
  const { t, resolveField, currentFormDesign, previewMode } = useFormContext();
  const isDesignPreview = previewMode === "design";
  const [isMobile] = useMediaQuery(BELOW_LG_QUERY);
  const resolvedField = currentField ? resolveField(currentField) : undefined;
  const textPlaceHolder =
    resolvedField?.placeholder ?? t("ask.text.placeholder");

  const formHook = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: {
      answer: "",
    },
  });

  const answerText = formHook.watch("answer");
  const errorMessage = formHook.formState.errors.answer?.message;
  const shakeRef = useErrorShake<HTMLTextAreaElement>(
    errorMessage,
    formHook.formState.submitCount,
  );

  const submitPreviewAnswer = async (answer: string) => {
    await submitAnswer(answer);
    formHook.reset();
    formHook.setFocus("answer");
  };

  const handleFormSubmit = async (formData: FormData) => {
    await submitPreviewAnswer(formData.answer);
  };

  const handleInvalidSubmit = () => {
    // Design preview has no validation: pressing Enter or Answer on an empty
    // or invalid draft answer still advances locally to the next field.
    if (isDesignPreview) {
      void submitPreviewAnswer("Design preview sample answer");
    }
  };

  const submitForm = formHook.handleSubmit(
    handleFormSubmit,
    handleInvalidSubmit,
  );

  const { inputRef } = useAutoHeightHook({ value: answerText });

  return (
    <Form {...formHook}>
      <form onSubmit={(event) => void submitForm(event)}>
        <div>
          <FormField
            control={formHook.control}
            name="answer"
            render={({ field }) => (
              <FormItem
                className={cn("t-input-wrap", errorMessage && "is-error")}
              >
                <FormControl>
                  <Textarea
                    autoFocus
                    rows={inputConfiguration.isParagraph ? 4 : 1}
                    className={cn(
                      "t-input w-full  text-2xl",
                      !inputConfiguration.isParagraph
                        ? cn(
                            "rounded-none border-0 bg-transparent ps-0	 focus-visible:ring-0 focus-visible:ring-transparent  focus-visible:ring-offset-0",
                            getAccentFocusClass(currentFormDesign.theme),
                            currentFormDesign.theme?.accentColor &&
                              "focus-visible:ring-2 focus-visible:ring-offset-2",
                          )
                        : getBoxedInputClasses(currentFormDesign.theme),
                      errorMessage && "is-error",
                    )}
                    placeholder={textPlaceHolder}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        // On desktop: Enter submits, Shift+Enter adds new line
                        if (!isMobile) {
                          if (!event.shiftKey) {
                            event.preventDefault();
                            void submitForm();
                          }
                          // If Shift+Enter, do nothing (default behavior adds a new line)
                        }
                        // On mobile: Enter always adds a new line (default behavior)
                      }
                    }}
                    {...field}
                    ref={(element) => {
                      field.ref(element);
                      inputRef.current = element;
                      shakeRef.current = element;
                    }}
                  />
                </FormControl>
                <DynamicFormErrorMessage />
                {!isMobile && (
                  <p className="text-xs text-muted-foreground mt-1 italic">
                    {t("ask.text.enterHint")}
                  </p>
                )}
              </FormItem>
            )}
          />
          <div className="mt-8 lg:hidden">
            <Button
              type="submit"
              size="lg"
              className={cn(
                "w-full rounded-lg text-xl h-auto py-2 font-medium",
                ...getPrimaryButtonClasses(currentFormDesign.theme),
              )}
            >
              {t("ask.text.answer")}
            </Button>
          </div>
        </div>
      </form>
    </Form>
  );
}
