"use client";

import {
  type FormField as FormFieldSchema,
  type Form as FormSchema,
  type FormTone,
  updateFormSchema,
} from "@convoform/db/src/schema";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Badge,
} from "@convoform/ui";
import { Skeleton } from "@convoform/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod/v4";

import { useFormContext } from "@/components/formViewer/formContext";
import { cn } from "@/lib/utils";
import { api } from "@/trpc/react";
import { FORM_SECTIONS_ENUMS } from "@convoform/db/src/schema/formDesigns/constants";
import { CustomizeEndScreenCard } from "./customizeEndScreenCard";
import { FormInfoSection } from "./formInfoSection";
import { useQuietAutosave } from "./quietAutosave";
import { useFormFieldsState } from "./useFormFieldsState";
import { WelcomeScreenSection } from "./welcomeScreenSection";

type Props = {
  form: FormSchema & {
    formFields: FormFieldSchema[];
  };
};

type FormAutosaveSnapshot = {
  welcomeScreenTitle: string;
  welcomeScreenMessage: string;
  welcomeScreenCTALabel: string;
  overview: string;
  tone: FormTone;
  formFieldsOrders: string[];
};

export function FormEditorCard({ form }: Readonly<Props>) {
  const queryClient = useQueryClient();
  const updateForm = api.form.updateForm.useMutation({
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: [["form"]],
      });
    },
  });

  const { fieldsOrders, formFields, handleUpdateFieldsOrder } =
    useFormFieldsState(form);

  const {
    setCurrentSection,
    currentSection,
    updateFormDraft,
    updateFieldOrderDraft,
  } = useFormContext();

  const formHook = useForm<z.infer<typeof updateFormSchema>>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(updateFormSchema) as any,
    defaultValues: form as unknown as z.infer<typeof updateFormSchema>,
  });

  const isErrorInLandingPageFields =
    formHook.formState.errors.welcomeScreenTitle ||
    formHook.formState.errors.welcomeScreenMessage ||
    formHook.formState.errors.welcomeScreenCTALabel;

  const watchedValues = formHook.watch();
  const {
    welcomeScreenTitle,
    welcomeScreenMessage,
    welcomeScreenCTALabel,
    overview,
    tone,
  } = watchedValues;
  const tonePreset = tone?.preset ?? "default";
  const toneCustomText = tone?.customText ?? "";

  const latestFormRef = useRef(form);
  latestFormRef.current = form;
  const fieldsOrdersRef = useRef(fieldsOrders);
  fieldsOrdersRef.current = fieldsOrders;

  const { schedule, flush } = useQuietAutosave<FormAutosaveSnapshot>({
    sourceId: "form-fields",
    getSnapshot: () => {
      const values = formHook.getValues();
      return {
        welcomeScreenTitle: values.welcomeScreenTitle ?? "",
        welcomeScreenMessage: values.welcomeScreenMessage ?? "",
        welcomeScreenCTALabel: values.welcomeScreenCTALabel ?? "",
        overview: values.overview ?? "",
        tone: {
          preset: values.tone?.preset ?? "default",
          customText: values.tone?.customText ?? "",
        },
        formFieldsOrders: [...fieldsOrdersRef.current],
      };
    },
    isEqual: (a, b) =>
      a.welcomeScreenTitle === b.welcomeScreenTitle &&
      a.welcomeScreenMessage === b.welcomeScreenMessage &&
      a.welcomeScreenCTALabel === b.welcomeScreenCTALabel &&
      a.overview === b.overview &&
      a.tone.preset === b.tone.preset &&
      a.tone.customText === b.tone.customText &&
      a.formFieldsOrders.length === b.formFieldsOrders.length &&
      a.formFieldsOrders.every((id, index) => id === b.formFieldsOrders[index]),
    validate: () => formHook.trigger(),
    save: async (snapshot) => {
      const latestForm = latestFormRef.current;
      const { name: _name, ...latestFormWithoutName } = latestForm;
      const payload = {
        ...latestFormWithoutName,
        welcomeScreenTitle: snapshot.welcomeScreenTitle,
        welcomeScreenMessage: snapshot.welcomeScreenMessage,
        welcomeScreenCTALabel: snapshot.welcomeScreenCTALabel,
        overview: snapshot.overview,
        tone: snapshot.tone,
        formFieldsOrders: snapshot.formFieldsOrders,
      } as unknown as z.infer<typeof updateFormSchema>;
      await updateForm.mutateAsync(payload);
    },
  });

  const previousAutosaveValuesRef = useRef({
    welcomeScreenTitle: welcomeScreenTitle ?? "",
    welcomeScreenMessage: welcomeScreenMessage ?? "",
    welcomeScreenCTALabel: welcomeScreenCTALabel ?? "",
    overview: overview ?? "",
    tonePreset,
    toneCustomText,
    ordersKey: fieldsOrders.join("|"),
  });

  useEffect(() => {
    const next = {
      welcomeScreenTitle: welcomeScreenTitle ?? "",
      welcomeScreenMessage: welcomeScreenMessage ?? "",
      welcomeScreenCTALabel: welcomeScreenCTALabel ?? "",
      overview: overview ?? "",
      tonePreset,
      toneCustomText,
      ordersKey: fieldsOrders.join("|"),
    };
    const previous = previousAutosaveValuesRef.current;
    const textChanged =
      next.welcomeScreenTitle !== previous.welcomeScreenTitle ||
      next.welcomeScreenMessage !== previous.welcomeScreenMessage ||
      next.welcomeScreenCTALabel !== previous.welcomeScreenCTALabel ||
      next.overview !== previous.overview ||
      next.tonePreset !== previous.tonePreset ||
      next.toneCustomText !== previous.toneCustomText;
    const orderChanged = next.ordersKey !== previous.ordersKey;
    previousAutosaveValuesRef.current = next;

    if (!textChanged && !orderChanged) {
      return;
    }
    if (orderChanged && !textChanged) {
      const serverOrdersKey = latestFormRef.current.formFieldsOrders.join("|");
      if (next.ordersKey === serverOrdersKey) {
        return;
      }
      schedule(0);
      return;
    }
    schedule();
  }, [
    welcomeScreenTitle,
    welcomeScreenMessage,
    welcomeScreenCTALabel,
    overview,
    tonePreset,
    toneCustomText,
    fieldsOrders,
    schedule,
  ]);

  // Keep the design preview in sync with unsaved copy edits in the editor.
  useEffect(() => {
    updateFormDraft({
      welcomeScreenTitle: welcomeScreenTitle ?? "",
      welcomeScreenMessage: welcomeScreenMessage ?? "",
      welcomeScreenCTALabel: welcomeScreenCTALabel ?? "",
      overview: overview ?? "",
      tone: {
        preset: tonePreset,
        customText: toneCustomText,
      },
    });
  }, [
    welcomeScreenTitle,
    welcomeScreenMessage,
    welcomeScreenCTALabel,
    overview,
    tonePreset,
    toneCustomText,
    updateFormDraft,
  ]);

  // Dragging fields reorders the local list immediately, before autosave.
  useEffect(() => {
    updateFieldOrderDraft(fieldsOrders);
  }, [fieldsOrders, updateFieldOrderDraft]);

  const handleFormSubmit = () => {
    flush();
  };

  return (
    <div
      // To avoid showing vertical scrollbar when opening a accordion item
      className="overflow-x-hidden"
    >
      <Accordion
        type="single"
        collapsible
        className="w-full"
        value={currentSection}
        onValueChange={setCurrentSection}
      >
        <WelcomeScreenSection
          formHook={formHook}
          onSubmit={handleFormSubmit}
          isErrorInLandingPageFields={!!isErrorInLandingPageFields}
        />

        <FormInfoSection
          formHook={formHook}
          onSubmit={handleFormSubmit}
          formFields={formFields}
          fieldsOrders={fieldsOrders}
          formId={form.id}
          handleUpdateFieldsOrder={handleUpdateFieldsOrder}
        />

        <AccordionItem
          value={FORM_SECTIONS_ENUMS.endingScreen}
          className="border-none"
        >
          <AccordionTrigger
            className={cn("group font-medium  hover:no-underline ")}
          >
            <div className="flex items-center gap-3">
              <Badge
                variant="outline"
                className="text-md font-medium g-subtle group-data-[state=open]:bg-subtle-foreground group-data-[state=open]:text-white "
              >
                3
              </Badge>
              <span>Ending screen</span>
            </div>
          </AccordionTrigger>
          <AccordionContent className="pe-1 ps-10 pt-1">
            <CustomizeEndScreenCard form={form} />
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}

export const FormEditorFormSkeleton = () => {
  return (
    <div className="grid gap-2">
      <Skeleton className="h-5 w-[64px]" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-5 w-[64px]" />
      <Skeleton className="h-10 w-full" />
    </div>
  );
};
