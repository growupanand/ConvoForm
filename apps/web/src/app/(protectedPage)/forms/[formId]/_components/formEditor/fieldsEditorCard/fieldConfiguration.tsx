"use client";

import type { UseFormReturn } from "react-hook-form";

import type { InputTypeSchema } from "@convoform/db/src/schema";
import { FieldSectionHeader } from "./fieldSectionHeader";
import { InputConfigurationEditor } from "./inputConfigurationEditor";
import { InputTypeSelector } from "./inputTypeSelector";
import type { FormHookData } from "./useFieldSheet";

type Props = {
  formHook: UseFormReturn<FormHookData>;
  isFormBusy: boolean;
  hasExistingFileUploadField: boolean;
  hasExistingVideoField: boolean;
  isVideoFieldEnabled: boolean;
  selectedInputType: InputTypeSchema;
  onInputTypeChange: (inputType: InputTypeSchema) => void;
  existingResponseCount: number;
};

export function FieldConfiguration({
  formHook,
  isFormBusy,
  hasExistingFileUploadField,
  hasExistingVideoField,
  isVideoFieldEnabled,
  selectedInputType,
  onInputTypeChange,
  existingResponseCount,
}: Props) {
  return (
    <div>
      <FieldSectionHeader
        title="Answer Configuration"
        description="Configure how users will provide answers to this question"
      />
      <div className=" grid space-y-8">
        <div className="grid space-y-4">
          <InputTypeSelector
            formHook={formHook}
            isFormBusy={isFormBusy}
            hasExistingFileUploadField={hasExistingFileUploadField}
            hasExistingVideoField={hasExistingVideoField}
            isVideoFieldEnabled={isVideoFieldEnabled}
            onInputTypeChange={onInputTypeChange}
            existingResponseCount={existingResponseCount}
          />

          <InputConfigurationEditor
            inputType={selectedInputType}
            formHook={formHook}
          />
        </div>
      </div>
    </div>
  );
}
