"use client";

import {
  INPUT_TYPES_MAP,
  type InputTypeSchema,
  inputTypeEnum,
} from "@convoform/db/src/schema";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@convoform/ui";
import { useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import type { FormHookData } from "./useFieldSheet";

type Props = {
  formHook: UseFormReturn<FormHookData>;
  isFormBusy: boolean;
  hasExistingFileUploadField: boolean;
  hasExistingVideoField: boolean;
  isVideoFieldEnabled: boolean;
  onInputTypeChange: (inputType: InputTypeSchema) => void;
  existingResponseCount: number;
};

export function InputTypeSelector({
  formHook,
  isFormBusy,
  hasExistingFileUploadField,
  hasExistingVideoField,
  isVideoFieldEnabled,
  onInputTypeChange,
  existingResponseCount,
}: Props) {
  const [pendingInputType, setPendingInputType] =
    useState<InputTypeSchema | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  return (
    <>
      <FormField
        control={formHook.control}
        name="fieldConfiguration.inputType"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Input type</FormLabel>
            <Select
              onValueChange={(value) => {
                const nextInputType = value as InputTypeSchema;

                if (
                  field.value === "repeatableGroup" &&
                  nextInputType !== "repeatableGroup"
                ) {
                  setPendingInputType(nextInputType);
                  setIsConfirmOpen(true);
                  return;
                }

                onInputTypeChange(nextInputType);
              }}
              value={field.value}
              disabled={isFormBusy}
            >
              <FormControl>
                <SelectTrigger>
                  <SelectValue placeholder="Select an input type">
                    {field.value ? (
                      <span className="inline-flex items-center gap-2">
                        {
                          INPUT_TYPES_MAP[
                            field.value as keyof typeof INPUT_TYPES_MAP
                          ].name
                        }
                        {(field.value === "fileUpload" ||
                          field.value === "video") && (
                          <Badge variant="secondary">Beta</Badge>
                        )}
                      </span>
                    ) : null}
                  </SelectValue>
                </SelectTrigger>
              </FormControl>

              <SelectContent>
                {inputTypeEnum.options
                  .filter(
                    (inputType) =>
                      inputType !== "video" ||
                      isVideoFieldEnabled ||
                      field.value === "video",
                  )
                  .map((inputType) => {
                    const isVideo = inputType === "video";
                    const isDisabled = isVideo
                      ? hasExistingVideoField || !isVideoFieldEnabled
                      : inputType === "fileUpload" &&
                        hasExistingFileUploadField;
                    const disabledMessage = isVideo
                      ? hasExistingVideoField
                        ? "Only one video field allowed"
                        : "Video fields are not enabled for this organization"
                      : "Only one file upload field allowed";

                    return (
                      <SelectItem
                        key={inputType}
                        value={inputType}
                        disabled={isDisabled}
                        className={
                          isDisabled ? "opacity-50 cursor-not-allowed" : ""
                        }
                      >
                        <div>
                          <div>
                            {INPUT_TYPES_MAP[inputType].name}
                            {(inputType === "fileUpload" || isVideo) && (
                              <Badge variant="secondary" className="ms-2">
                                Beta
                              </Badge>
                            )}
                          </div>
                          {isDisabled && (
                            <div className="text-xs">{disabledMessage}</div>
                          )}
                        </div>
                      </SelectItem>
                    );
                  })}
              </SelectContent>
              <FormMessage />
            </Select>
            <FormDescription className="text-base flex items-center gap-2">
              {
                INPUT_TYPES_MAP[field.value as keyof typeof INPUT_TYPES_MAP]
                  .description
              }
            </FormDescription>
          </FormItem>
        )}
      />

      <AlertDialog
        open={isConfirmOpen}
        onOpenChange={(open) => {
          setIsConfirmOpen(open);
          if (!open) {
            setPendingInputType(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Change input type?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the group's fields (child fields and min/max).
              {existingResponseCount > 0 && (
                <>
                  {" "}
                  {existingResponseCount}{" "}
                  {existingResponseCount === 1 ? "response" : "responses"}{" "}
                  already have group answers; they stay stored.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingInputType) {
                  onInputTypeChange(pendingInputType);
                }
                setPendingInputType(null);
              }}
            >
              Change input type
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
