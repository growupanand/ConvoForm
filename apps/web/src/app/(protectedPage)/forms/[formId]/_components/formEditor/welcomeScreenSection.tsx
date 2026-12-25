import { cn } from "@/lib/utils";
import type { updateFormSchema } from "@convoform/db/src/schema";
import { FORM_SECTIONS_ENUMS } from "@convoform/db/src/schema/formDesigns/constants";
import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Badge,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Form as UIForm,
} from "@convoform/ui";
import type { UseFormReturn } from "react-hook-form";
import type { z } from "zod/v4";
import { HiddenFieldTextInput } from "./hiddenFieldTextInput";

type Props = {
  formHook: UseFormReturn<z.infer<typeof updateFormSchema>>;
  onSubmit: (formData: z.infer<typeof updateFormSchema>) => void;
  isErrorInLandingPageFields: boolean | undefined;
  formId: string;
  hiddenFields: string[];
};

export function WelcomeScreenSection({
  formHook,
  onSubmit,
  isErrorInLandingPageFields,
  formId,
  hiddenFields,
}: Props) {
  return (
    <AccordionItem
      value={FORM_SECTIONS_ENUMS.landingScreen}
      className="border-b-muted"
    >
      <AccordionTrigger
        className={cn(
          " group font-medium hover:no-underline ",
          isErrorInLandingPageFields && "text-red-500",
        )}
      >
        <div className="flex items-center gap-3">
          <Badge
            variant="outline"
            className="text-md font-medium bg-subtle group-data-[state=open]:bg-subtle-foreground group-data-[state=open]:text-white"
          >
            1
          </Badge>{" "}
          <span>Landing screen</span>
        </div>
      </AccordionTrigger>
      <UIForm {...formHook}>
        <form onSubmit={formHook.handleSubmit(onSubmit)}>
          <AccordionContent className="space-y-4 pe-1 ps-10 pt-1">
            <FormField
              control={formHook.control}
              name="welcomeScreenTitle"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Title</FormLabel>
                  <FormControl>
                    <HiddenFieldTextInput
                      {...field}
                      label="Title"
                      formId={formId}
                      hiddenFields={hiddenFields}
                      placeholder="Page Heading"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={formHook.control}
              name="welcomeScreenMessage"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Message</FormLabel>
                  <FormControl>
                    <HiddenFieldTextInput
                      {...field}
                      label="Message"
                      formId={formId}
                      hiddenFields={hiddenFields}
                      placeholder="Short message to display below heading"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={formHook.control}
              name="welcomeScreenCTALabel"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Button text</FormLabel>
                  <FormControl>
                    <HiddenFieldTextInput
                      {...field}
                      label="Button text"
                      formId={formId}
                      hiddenFields={hiddenFields}
                      placeholder="Button text (E.g. Fill form, Get started)"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </AccordionContent>
        </form>
      </UIForm>
    </AccordionItem>
  );
}
