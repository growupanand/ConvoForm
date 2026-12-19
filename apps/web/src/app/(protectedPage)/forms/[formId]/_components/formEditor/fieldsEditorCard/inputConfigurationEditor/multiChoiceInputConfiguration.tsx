"use client";

import { Button, FormDescription } from "@convoform/ui";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@convoform/ui";
import { Input } from "@convoform/ui";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useRef } from "react";
import { type UseFormReturn, useFieldArray } from "react-hook-form";

import { ToggleButton } from "@/components/common/toggleButton";
import { createOptionId } from "@/lib/createId";
import { cn } from "@/lib/utils";
import { OptionalText } from ".";
import type { FormHookData } from "../useFieldSheet";

type Props = {
  formHook: UseFormReturn<FormHookData>;
};

export function MultiChoiceInputConfiguration({ formHook }: Readonly<Props>) {
  const { fields, append, remove } = useFieldArray({
    control: formHook.control,
    name: "fieldConfiguration.inputConfiguration.options",
    // `id` is a data property used as the stable translation key. RHF's
    // default key name would shadow it, so keep its own internal key instead.
    keyName: "_rhfKey",
  });

  const hasMinimumRequiredChoices = fields.length <= 2;
  const hasOtherOption = fields.some((field) => field.isOther);
  const lastOtherLabel = useRef("Other");
  const allowMultiple = formHook.watch(
    "fieldConfiguration.inputConfiguration.allowMultiple",
  );

  useEffect(() => {
    if (fields && fields.length === 0) {
      append({ value: "", id: createOptionId() });
      append({ value: "", id: createOptionId() });
    }
  }, [fields]);

  const rememberOtherLabel = () => {
    const configuration = formHook.getValues("fieldConfiguration");
    if (configuration.inputType !== "multipleChoice") {
      return;
    }
    const otherLabel = (configuration.inputConfiguration.options ?? [])
      .find((option) => option.isOther)
      ?.value.trim();
    if (otherLabel) {
      lastOtherLabel.current = otherLabel;
    }
  };

  // Remove "Other" option when allowMultiple becomes true
  useEffect(() => {
    if (allowMultiple) {
      const otherIndex = fields.findIndex((field) => field.isOther);
      if (otherIndex !== -1) {
        rememberOtherLabel();
        remove(otherIndex);
      }
    }
  }, [allowMultiple]);

  // Handle "Other" option toggle
  const handleOtherOptionToggle = (enabled: boolean) => {
    if (enabled) {
      // Add an "Other" option
      append({
        value: lastOtherLabel.current,
        isOther: true,
        id: createOptionId(),
      });
    } else {
      // Remove any "Other" option
      const otherIndex = fields.findIndex((field) => field.isOther);
      if (otherIndex !== -1) {
        rememberOtherLabel();
        remove(otherIndex);
      }
    }
  };

  return (
    <div className="grid gap-4">
      <FormField
        control={formHook.control}
        name="fieldConfiguration.inputConfiguration.options"
        render={() => (
          <FormItem className="space-y-6">
            {fields.map((field, index) => (
              <div key={field._rhfKey} className="mb-2">
                <FormField
                  control={formHook.control}
                  name={`fieldConfiguration.inputConfiguration.options.${index}.value`}
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center gap-4 relative group">
                        <FormControl>
                          <Input
                            {...field}
                            placeholder="Type a choice name"
                            maxLength={100}
                            showValueCount
                          />
                        </FormControl>
                        <Button
                          className={cn(
                            "absolute -right-2 -top-2 hidden group-hover:block",
                            hasMinimumRequiredChoices || fields[index]?.isOther
                              ? "group-hover:hidden"
                              : "",
                          )}
                          type="button"
                          size="xs"
                          variant="destructive"
                          onClick={() => remove(index)}
                          disabled={
                            hasMinimumRequiredChoices || fields[index]?.isOther
                          }
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                      {fields[index]?.isOther && (
                        <FormDescription className="mt-1 ml-1 text-xs">
                          This is the "Other" option with a text field
                        </FormDescription>
                      )}
                      <FormMessage className="text-xs" />
                    </FormItem>
                  )}
                />
              </div>
            ))}
          </FormItem>
        )}
      />

      <div className="mt-2">
        <Button
          size="sm"
          variant="outline"
          type="button"
          onClick={() => append({ value: "", id: createOptionId() })}
        >
          <Plus className="mr-2 size-4" /> Add choice
        </Button>
      </div>
      <FormItem>
        <FormControl className="!mt-0">
          <ToggleButton
            className="w-full justify-between"
            label="Allow 'Other' option"
            id="allow-other-option"
            switchProps={{
              checked: hasOtherOption,
              onCheckedChange: handleOtherOptionToggle,
              disabled: allowMultiple,
            }}
          />
        </FormControl>
      </FormItem>
      {hasOtherOption && (
        <FormField
          control={formHook.control}
          name="fieldConfiguration.inputConfiguration.otherPlaceholder"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                Other option placeholder <OptionalText />
              </FormLabel>
              <FormControl>
                <Input
                  {...field}
                  value={field.value ?? ""}
                  placeholder="Please specify..."
                  maxLength={500}
                />
              </FormControl>
              <FormDescription>
                Shown in the text box after the respondent selects the "Other"
                option. Leave empty to use the default placeholder.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
      {/* Allow Multiple Selection checkbox */}
      <FormField
        control={formHook.control}
        name="fieldConfiguration.inputConfiguration.allowMultiple"
        render={({ field }) => (
          <FormItem>
            <FormControl className="!mt-0">
              <ToggleButton
                className="w-full justify-between"
                label="Allow multiple selections"
                id="allow-multiple-selections"
                switchProps={{
                  checked: field.value,
                  onCheckedChange: field.onChange,
                }}
              />
            </FormControl>
          </FormItem>
        )}
      />
    </div>
  );
}
