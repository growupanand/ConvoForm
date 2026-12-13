import {
  type FormField as FormFieldSchema,
  type InputTypeSchema,
  getRepeatableGroupDefaultConfig,
  updateFormFieldSchema,
  videoInputConfigSchema,
} from "@convoform/db/src/schema";
import { toast } from "@convoform/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod/v4";

import { useAutoHeightHook } from "@/hooks/auto-height-hook";
import { createOptionId } from "@/lib/createId";
import { api } from "@/trpc/react";

const formHookSchema = updateFormFieldSchema.omit({ id: true });
export type FormHookData = z.infer<typeof formHookSchema>;

/**
 * Multiple-choice option ids are stable translation keys. Ids are optional for
 * options created before language support, so assign them the next time the
 * field is saved.
 */
function ensureMultipleChoiceOptionIds(
  fieldConfiguration: FormHookData["fieldConfiguration"],
): FormHookData["fieldConfiguration"] {
  if (fieldConfiguration.inputType !== "multipleChoice") {
    return fieldConfiguration;
  }

  if (
    fieldConfiguration.inputConfiguration.options.every((option) => option.id)
  ) {
    return fieldConfiguration;
  }

  return {
    ...fieldConfiguration,
    inputConfiguration: {
      ...fieldConfiguration.inputConfiguration,
      options: fieldConfiguration.inputConfiguration.options.map((option) => ({
        ...option,
        id: option.id ?? createOptionId(),
      })),
    },
  };
}

type UseFieldSheetProps = {
  formField: FormFieldSchema;
  formFields: FormFieldSchema[];
  onOpenChange: (open: boolean) => void;
};

/**
 * Every non-group type accepts an empty configuration; the type-specific
 * editors fill in their own defaults. Resetting when leaving a group removes
 * the group-only `childFields`/`minEntries`/`maxEntries` keys.
 */
function getDefaultInputConfiguration(inputType: InputTypeSchema) {
  if (inputType === "repeatableGroup") {
    return getRepeatableGroupDefaultConfig();
  }

  if (inputType === "video") {
    return videoInputConfigSchema.parse({});
  }

  return {};
}

export function useFieldSheet({
  formField,
  formFields,
  onOpenChange,
}: UseFieldSheetProps) {
  const formDefaultValue: FormHookData = {
    fieldName: formField.fieldName,
    fieldDescription: formField.fieldDescription,
    fieldConfiguration:
      formField.fieldConfiguration as FormHookData["fieldConfiguration"],
  };

  const queryClient = useQueryClient();
  const updateFormFieldMutation = api.formField.updateFormField.useMutation({
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: [["form"]],
      });
      onOpenChange(false);
    },
  });

  const isSavingFormField = updateFormFieldMutation.isPending;

  const deleteFormFieldMutation = api.formField.deleteFormField.useMutation({
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: [["form"]],
      });
      onOpenChange(false);
    },
  });

  const isDeletingFormField = deleteFormFieldMutation.isPending;
  const isFormBusy = isDeletingFormField || isSavingFormField;

  const handleDeleteField = () => {
    const deletePromise = deleteFormFieldMutation.mutateAsync({
      id: formField.id,
    });
    toast.promise(deletePromise, {
      loading: "Deleting field...",
      success: "Field deleted successfully",
      error: "Failed to delete field",
    });
  };

  const formHook = useForm<FormHookData>({
    defaultValues: formDefaultValue,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(formHookSchema) as any,
  });

  const selectedInputType = formHook.watch("fieldConfiguration.inputType");
  const fieldDescription = formHook.watch("fieldDescription");

  const { data: existingResponseCount = 0 } =
    api.conversation.getFormFieldResponseCount.useQuery(
      { formId: formField.formId, fieldId: formField.id },
      {
        enabled: formField.fieldConfiguration.inputType === "repeatableGroup",
        staleTime: 30_000,
      },
    );

  /**
   * `fieldConfiguration` is a discriminated union. Switching to or away from a
   * repeatable group must replace the whole object; patching only `inputType`
   * would leave a configuration that does not match the selected shape.
   */
  const handleInputTypeChange = (inputType: InputTypeSchema) => {
    const currentConfiguration = formHook.getValues("fieldConfiguration");

    if (currentConfiguration.inputType === inputType) {
      return;
    }

    if (inputType === "repeatableGroup" || inputType === "video") {
      formHook.setValue(
        "fieldConfiguration",
        {
          inputType,
          inputConfiguration: getDefaultInputConfiguration(inputType),
        } as FormHookData["fieldConfiguration"],
        { shouldDirty: true },
      );
      return;
    }

    if (
      currentConfiguration.inputType === "repeatableGroup" ||
      currentConfiguration.inputType === "video"
    ) {
      formHook.setValue(
        "fieldConfiguration",
        {
          inputType,
          inputConfiguration: getDefaultInputConfiguration(inputType),
        } as FormHookData["fieldConfiguration"],
        { shouldDirty: true },
      );
      return;
    }

    formHook.setValue(
      "fieldConfiguration",
      {
        ...currentConfiguration,
        inputType,
      } as FormHookData["fieldConfiguration"],
      { shouldDirty: true },
    );
  };

  // Check if a file upload field already exists in the form (excluding current field)
  const hasExistingFileUploadField = formFields.some(
    (field) =>
      field.fieldConfiguration.inputType === "fileUpload" &&
      field.id !== formField.id,
  );

  const hasExistingVideoField = formFields.some(
    (field) =>
      field.fieldConfiguration.inputType === "video" &&
      field.id !== formField.id,
  );

  const { inputRef } = useAutoHeightHook({ value: fieldDescription });

  const onSubmit = (formData: FormHookData) => {
    const fieldConfiguration = ensureMultipleChoiceOptionIds(
      formData.fieldConfiguration,
    );

    const updatePromise = updateFormFieldMutation.mutateAsync({
      id: formField.id,
      ...formData,
      fieldConfiguration,
    });

    toast.promise(updatePromise, {
      loading: "Saving changes...",
      success: "Changes saved successfully",
      error: "Failed to save changes",
    });
  };

  useEffect(() => {
    formHook.reset(formDefaultValue);
  }, [formField]);

  return {
    formHook,
    isFormBusy,
    handleDeleteField,
    onSubmit,
    hasExistingFileUploadField,
    hasExistingVideoField,
    inputRef,
    selectedInputType,
    handleInputTypeChange,
    existingResponseCount,
    originalInputType: formField.fieldConfiguration.inputType,
  };
}
