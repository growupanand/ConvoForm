"use client";

import { type Form, patchFormSchema } from "@convoform/db/src/schema";
import {
  Collapsible,
  CollapsibleContent,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Label,
  MutedText,
  Switch,
  Form as UIForm,
} from "@convoform/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod/v4";

import { useFormContext } from "@/components/formViewer/formContext";
import { api } from "@/trpc/react";
import { HiddenFieldTextInput } from "./hiddenFieldTextInput";
import { useQuietAutosave } from "./quietAutosave";

type Props = {
  form: Pick<
    Form,
    | "id"
    | "showCustomEndScreenMessage"
    | "customEndScreenMessage"
    | "endScreenCTAUrl"
    | "endScreenCTALabel"
    | "hiddenFields"
  >;
};

const formHookSchema = patchFormSchema.omit({ id: true }).extend({
  endScreenCTAUrl: z
    .union([
      z.literal(""),
      z
        .string()
        .trim()
        .pipe(
          z.url({
            protocol: /^https?$/,
            error: "Enter a full URL, e.g. https://yoursite.com",
          }),
        ),
    ])
    .nullable()
    .optional(),
});

type EndScreenSnapshot = {
  showCustomEndScreenMessage: boolean;
  customEndScreenMessage: string;
  endScreenCTAUrl: string;
  endScreenCTALabel: string;
};

export function CustomizeEndScreenCard({ form }: Readonly<Props>) {
  const { updateFormDraft, clearFormDraft } = useFormContext();
  const [showCustomEndScreenMessage, setShowCustomEndScreenMessage] = useState(
    form.showCustomEndScreenMessage,
  );
  const showCustomEndScreenMessageRef = useRef(showCustomEndScreenMessage);
  showCustomEndScreenMessageRef.current = showCustomEndScreenMessage;

  const queryClient = useQueryClient();
  const patchForm = api.form.patch.useMutation({
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: [["form"]],
      });
    },
  });

  const formHook = useForm({
    defaultValues: {
      endScreenCTAUrl: form.endScreenCTAUrl || "",
      endScreenCTALabel: form.endScreenCTALabel || "",
      customEndScreenMessage: form.customEndScreenMessage || "",
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(formHookSchema) as any,
  });

  const endScreenCTAUrlValue = formHook.watch("endScreenCTAUrl") ?? "";
  const endScreenCTALabelValue = formHook.watch("endScreenCTALabel") ?? "";
  const customEndScreenMessageValue =
    formHook.watch("customEndScreenMessage") ?? "";
  const showEndScreenCTAButtonField = !!endScreenCTAUrlValue;

  const { schedule, flush } = useQuietAutosave<EndScreenSnapshot>({
    sourceId: "ending-screen",
    getSnapshot: () => {
      const values = formHook.getValues();
      return {
        showCustomEndScreenMessage: showCustomEndScreenMessageRef.current,
        customEndScreenMessage: values.customEndScreenMessage ?? "",
        endScreenCTAUrl: values.endScreenCTAUrl ?? "",
        endScreenCTALabel: values.endScreenCTALabel ?? "",
      };
    },
    isEqual: (a, b) =>
      a.showCustomEndScreenMessage === b.showCustomEndScreenMessage &&
      a.customEndScreenMessage === b.customEndScreenMessage &&
      a.endScreenCTAUrl === b.endScreenCTAUrl &&
      a.endScreenCTALabel === b.endScreenCTALabel,
    validate: () => formHook.trigger(),
    save: async (snapshot) => {
      const ctaUrl = snapshot.endScreenCTAUrl.trim();
      const ctaLabel = snapshot.endScreenCTALabel.trim();
      await patchForm.mutateAsync({
        id: form.id,
        showCustomEndScreenMessage: snapshot.showCustomEndScreenMessage,
        customEndScreenMessage: snapshot.customEndScreenMessage,
        endScreenCTAUrl: ctaUrl === "" ? null : ctaUrl,
        endScreenCTALabel: ctaLabel === "" ? null : ctaLabel,
      });
    },
  });

  const handleToggleShowCustomEndScreenMessage = (checked: boolean) => {
    showCustomEndScreenMessageRef.current = checked;
    setShowCustomEndScreenMessage(checked);
    schedule(0);
  };

  const previousValuesRef = useRef({
    endScreenCTAUrl: endScreenCTAUrlValue,
    endScreenCTALabel: endScreenCTALabelValue,
    customEndScreenMessage: customEndScreenMessageValue,
  });

  useEffect(() => {
    const next = {
      endScreenCTAUrl: endScreenCTAUrlValue,
      endScreenCTALabel: endScreenCTALabelValue,
      customEndScreenMessage: customEndScreenMessageValue,
    };
    const previous = previousValuesRef.current;
    if (
      next.endScreenCTAUrl === previous.endScreenCTAUrl &&
      next.endScreenCTALabel === previous.endScreenCTALabel &&
      next.customEndScreenMessage === previous.customEndScreenMessage
    ) {
      return;
    }
    previousValuesRef.current = next;
    schedule();
  }, [
    endScreenCTAUrlValue,
    endScreenCTALabelValue,
    customEndScreenMessageValue,
    schedule,
  ]);

  useEffect(() => {
    updateFormDraft({
      showCustomEndScreenMessage,
      customEndScreenMessage: customEndScreenMessageValue || null,
      endScreenCTALabel: endScreenCTALabelValue || null,
      endScreenCTAUrl: endScreenCTAUrlValue || null,
    });
  }, [
    customEndScreenMessageValue,
    endScreenCTAUrlValue,
    endScreenCTALabelValue,
    showCustomEndScreenMessage,
    updateFormDraft,
  ]);

  useEffect(() => {
    return () => {
      clearFormDraft([
        "showCustomEndScreenMessage",
        "customEndScreenMessage",
        "endScreenCTALabel",
        "endScreenCTAUrl",
      ]);
    };
  }, [clearFormDraft]);

  return (
    <UIForm {...formHook}>
      <form
        onSubmit={formHook.handleSubmit(() => flush())}
        className="space-y-4"
      >
        <div className="grid space-y-4">
          <div className="grid space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="grid space-y-2">
                <Label
                  htmlFor="showCustomEndScreenMessageSwitch"
                  className="cursor-pointer"
                >
                  Custom message
                </Label>
                <MutedText>Display custom text after form submission</MutedText>
              </div>
              <Switch
                checked={showCustomEndScreenMessage}
                onCheckedChange={handleToggleShowCustomEndScreenMessage}
                id="showCustomEndScreenMessageSwitch"
              />
            </div>
            <Collapsible open={showCustomEndScreenMessage}>
              <CollapsibleContent>
                <FormField
                  control={formHook.control}
                  name="customEndScreenMessage"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="sr-only">
                        Custom message text
                      </FormLabel>
                      <FormControl>
                        <HiddenFieldTextInput
                          {...field}
                          label="Custom message"
                          multiline
                          formId={form.id}
                          hiddenFields={form.hiddenFields ?? []}
                          value={field.value ?? ""}
                          placeholder="Thank you for filling the form!"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CollapsibleContent>
            </Collapsible>
          </div>
          <div className="space-y-4">
            <FormField
              control={formHook.control}
              name="endScreenCTAUrl"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>CTA Button URL (Optional)</FormLabel>
                  <FormDescription>
                    Navigate to your website after form submission
                  </FormDescription>
                  <FormControl>
                    <Input
                      {...field}
                      value={field.value ?? ""}
                      placeholder="E.g https://yoursite.com"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {showEndScreenCTAButtonField && (
              <FormField
                control={formHook.control}
                name="endScreenCTALabel"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>CTA Button Text (Optional)</FormLabel>
                    <FormControl>
                      <HiddenFieldTextInput
                        {...field}
                        label="CTA Button Text"
                        formId={form.id}
                        hiddenFields={form.hiddenFields ?? []}
                        value={field.value ?? ""}
                        placeholder="Default: Done"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
          </div>
        </div>
      </form>
    </UIForm>
  );
}
