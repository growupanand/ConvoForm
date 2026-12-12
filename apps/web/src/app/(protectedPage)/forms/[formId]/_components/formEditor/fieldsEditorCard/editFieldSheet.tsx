"use client";

import type { FormField as FormFieldSchema } from "@convoform/db/src/schema";
import {
  Form,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@convoform/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { FieldBasicInfo } from "./fieldBasicInfo";
import { FieldConfiguration } from "./fieldConfiguration";
import { FieldSheetActions } from "./fieldSheetActions";
import { useFieldSheet } from "./useFieldSheet";

type Props = {
  formField: FormFieldSchema;
  formFields: FormFieldSchema[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function EditFieldSheet({
  formField,
  formFields,
  open,
  onOpenChange,
}: Readonly<Props>) {
  const {
    formHook,
    isFormBusy,
    onSubmit,
    handleDeleteField,
    selectedInputType,
    hasExistingFileUploadField,
    hasExistingVideoField,
    isVideoFieldEnabled,
    inputRef,
    handleInputTypeChange,
    existingResponseCount,
  } = useFieldSheet({ formField, formFields, onOpenChange });

  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const [hasMoreSettings, setHasMoreSettings] = useState(false);

  const updateScrollHint = useCallback(() => {
    const element = scrollAreaRef.current;
    if (!element) {
      return;
    }
    setHasMoreSettings(
      element.scrollHeight - element.scrollTop - element.clientHeight > 8,
    );
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }
    const frame = requestAnimationFrame(updateScrollHint);
    return () => cancelAnimationFrame(frame);
  }, [open, selectedInputType, updateScrollHint]);

  return (
    <Sheet open={open} onOpenChange={!isFormBusy ? onOpenChange : undefined}>
      <SheetContent
        side="left"
        className="flex w-[500px] min-w-[500px] max-w-[500px] flex-col space-y-6"
      >
        <SheetHeader>
          <SheetTitle>Edit form field</SheetTitle>
        </SheetHeader>

        <Form {...formHook}>
          <form
            onSubmit={formHook.handleSubmit(onSubmit)}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="relative min-h-0 flex-1">
              <div
                ref={scrollAreaRef}
                onScroll={updateScrollHint}
                className="h-full overflow-y-auto pe-5 ps-2 pb-6 [scrollbar-gutter:stable] [scrollbar-width:thin] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar]:w-2"
              >
                <div className="mb-6 space-y-10">
                  <FieldBasicInfo
                    formHook={formHook}
                    isFormBusy={isFormBusy}
                    inputRef={inputRef}
                  />
                  <FieldConfiguration
                    formHook={formHook}
                    isFormBusy={isFormBusy}
                    hasExistingFileUploadField={hasExistingFileUploadField}
                    hasExistingVideoField={hasExistingVideoField}
                    isVideoFieldEnabled={isVideoFieldEnabled}
                    selectedInputType={selectedInputType}
                    onInputTypeChange={handleInputTypeChange}
                    existingResponseCount={existingResponseCount}
                  />
                </div>
              </div>
              {hasMoreSettings && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 flex h-12 items-end justify-center bg-gradient-to-t from-background via-background/90 to-transparent pb-1 text-[11px] font-medium text-muted-foreground"
                >
                  Scroll for more settings
                </div>
              )}
            </div>
            <div className="shrink-0 border-t border-border bg-background pt-4">
              <FieldSheetActions
                isFormBusy={isFormBusy}
                onDelete={handleDeleteField}
              />
            </div>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  );
}
