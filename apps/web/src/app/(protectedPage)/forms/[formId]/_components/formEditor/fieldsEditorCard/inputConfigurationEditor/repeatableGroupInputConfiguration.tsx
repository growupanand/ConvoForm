"use client";

import {
  CONTACTS_PRESET_CHILD_FIELDS,
  REPEATABLE_GROUP_CHILD_INPUT_TYPES,
  REPEATABLE_GROUP_MAX_CHILD_FIELDS,
  REPEATABLE_GROUP_MAX_ENTRIES,
  type RepeatableGroupChildInputType,
  getRepeatableGroupDefaultConfig,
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
  Button,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormMessage,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from "@convoform/ui";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { type UseFormReturn, useFieldArray } from "react-hook-form";

import type { FormHookData } from "../useFieldSheet";

type Props = {
  formHook: UseFormReturn<FormHookData>;
};

const CHILD_TYPE_LABELS: Record<RepeatableGroupChildInputType, string> = {
  text: "Text",
  phone: "Phone",
  email: "Email",
};

const CHILD_FIELDS_PATH =
  "fieldConfiguration.inputConfiguration.childFields" as const;
const MIN_ENTRIES_PATH =
  "fieldConfiguration.inputConfiguration.minEntries" as const;
const MAX_ENTRIES_PATH =
  "fieldConfiguration.inputConfiguration.maxEntries" as const;
const PRESET_PATH = "fieldConfiguration.inputConfiguration.preset" as const;

const CHILD_FIELD_COLUMNS =
  "grid grid-cols-[1.25rem_minmax(0,1fr)_7rem_auto] gap-2 px-3";

export function RepeatableGroupInputConfiguration({
  formHook,
}: Readonly<Props>) {
  const { fields, append, remove, move } = useFieldArray({
    control: formHook.control,
    name: CHILD_FIELDS_PATH,
  });

  const [pendingRemoveIndex, setPendingRemoveIndex] = useState<number | null>(
    null,
  );
  const minEntries = formHook.watch(MIN_ENTRIES_PATH) ?? 1;
  const maxEntries = formHook.watch(MAX_ENTRIES_PATH) ?? 4;
  const preset = formHook.watch(PRESET_PATH);
  const watchedChildFields = formHook.watch(CHILD_FIELDS_PATH);

  const applyPreset = (value: string) => {
    if (value === "contacts") {
      formHook.setValue(
        CHILD_FIELDS_PATH,
        CONTACTS_PRESET_CHILD_FIELDS.map((field) => ({ ...field })),
        { shouldDirty: true, shouldValidate: true },
      );
      formHook.setValue(PRESET_PATH, "contacts", { shouldDirty: true });
      return;
    }

    formHook.setValue(
      CHILD_FIELDS_PATH,
      getRepeatableGroupDefaultConfig().childFields,
      { shouldDirty: true, shouldValidate: true },
    );
    formHook.setValue(PRESET_PATH, undefined, { shouldDirty: true });
  };

  const handleRemoveChildField = (index: number) => {
    if (fields.length <= 1) {
      return;
    }

    remove(index);
  };

  const handleRequestRemove = (index: number) => {
    const childFieldName = fields[index]?.name ?? "";

    if (childFieldName.trim()) {
      setPendingRemoveIndex(index);
      return;
    }

    handleRemoveChildField(index);
  };

  const pendingChildFieldName =
    pendingRemoveIndex === null ? "" : fields[pendingRemoveIndex]?.name ?? "";

  return (
    <div className="grid gap-6">
      <FormField
        control={formHook.control}
        name={CHILD_FIELDS_PATH}
        render={() => (
          <FormItem className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <h3 className="text-sm font-medium">Child fields</h3>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {fields.length} / {REPEATABLE_GROUP_MAX_CHILD_FIELDS}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">Preset</span>
                <FormField
                  control={formHook.control}
                  name={PRESET_PATH}
                  render={() => (
                    <Select
                      value={preset === "contacts" ? "contacts" : "blank"}
                      onValueChange={applyPreset}
                    >
                      <SelectTrigger
                        className="h-8 w-36 text-xs"
                        aria-label="Start from preset"
                        title="Presets replace the child fields once. You can edit them after."
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="contacts">Contacts</SelectItem>
                        <SelectItem value="blank">Blank group</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border bg-card">
              <div
                className={`${CHILD_FIELD_COLUMNS} items-center border-b bg-muted/30 py-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground`}
              >
                <span className="text-center">#</span>
                <span>Label</span>
                <span>Type</span>
                <span className="sr-only">Actions</span>
              </div>

              <div className="divide-y">
                {fields.map((field, index) => {
                  const childName =
                    watchedChildFields?.[index]?.name ?? field.name;
                  const childInputType =
                    watchedChildFields?.[index]?.inputType ?? field.inputType;

                  return (
                    <div key={field.id} className="py-2">
                      <div className={`${CHILD_FIELD_COLUMNS} items-start`}>
                        <span className="pt-2 text-center text-xs tabular-nums text-muted-foreground">
                          {index + 1}
                        </span>

                        <FormField
                          control={formHook.control}
                          name={`${CHILD_FIELDS_PATH}.${index}.name`}
                          render={({ field: nameField }) => (
                            <FormItem className="min-w-0 space-y-1">
                              <FormControl>
                                <Input
                                  {...nameField}
                                  placeholder="e.g. Phone"
                                  maxLength={50}
                                  showValueCount
                                  aria-label={`Child field ${index + 1} label`}
                                  className="bg-card"
                                />
                              </FormControl>
                              <FormMessage className="text-xs" />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={formHook.control}
                          name={`${CHILD_FIELDS_PATH}.${index}.inputType`}
                          render={({ field: typeField }) => (
                            <FormItem className="min-w-0 space-y-1">
                              <Select
                                value={typeField.value}
                                onValueChange={typeField.onChange}
                              >
                                <FormControl>
                                  <SelectTrigger
                                    className="w-full"
                                    aria-label={`Child field ${index + 1} type`}
                                  >
                                    <SelectValue />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  {REPEATABLE_GROUP_CHILD_INPUT_TYPES.map(
                                    (inputType) => (
                                      <SelectItem
                                        key={inputType}
                                        value={inputType}
                                      >
                                        {CHILD_TYPE_LABELS[inputType]}
                                      </SelectItem>
                                    ),
                                  )}
                                </SelectContent>
                              </Select>
                              <FormMessage className="text-xs" />
                            </FormItem>
                          )}
                        />

                        <div className="flex items-start justify-end gap-0.5 pt-0.5">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-8 text-muted-foreground hover:text-foreground"
                            disabled={index === 0}
                            onClick={() => move(index, index - 1)}
                            aria-label={`Move ${field.name || "field"} up`}
                          >
                            <ArrowUp className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-8 text-muted-foreground hover:text-foreground"
                            disabled={index === fields.length - 1}
                            onClick={() => move(index, index + 1)}
                            aria-label={`Move ${field.name || "field"} down`}
                          >
                            <ArrowDown className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-8 text-muted-foreground hover:text-destructive"
                            disabled={fields.length <= 1}
                            onClick={() => handleRequestRemove(index)}
                            aria-label={`Remove ${field.name || "field"}`}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </div>

                      {childInputType === "phone" && (
                        <div className="mt-2 flex items-start justify-between gap-3 pl-7 pr-1">
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-foreground">
                              Require country code
                            </p>
                            <p className="text-xs leading-4 text-muted-foreground">
                              Respondents pick a country and the number is saved
                              with its code. Turn off for local numbers only.
                            </p>
                          </div>
                          <FormField
                            control={formHook.control}
                            name={`${CHILD_FIELDS_PATH}.${index}.requireCountryCode`}
                            render={({ field: countryCodeField }) => (
                              <FormItem className="flex shrink-0 items-center space-y-0 pt-0.5">
                                <FormControl>
                                  <Switch
                                    checked={countryCodeField.value !== false}
                                    onCheckedChange={countryCodeField.onChange}
                                    aria-label={`Require country code for ${childName || `field ${index + 1}`}`}
                                  />
                                </FormControl>
                              </FormItem>
                            )}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <Button
                type="button"
                variant="ghost"
                className="h-10 w-full justify-start rounded-none border-t px-3 text-sm font-medium text-muted-foreground hover:bg-emphasis/40 hover:text-foreground"
                disabled={fields.length >= REPEATABLE_GROUP_MAX_CHILD_FIELDS}
                onClick={() =>
                  append({
                    name: `Field ${fields.length + 1}`,
                    inputType: "text",
                  })
                }
              >
                <Plus className="mr-2 size-4" /> Add child field
              </Button>
            </div>

            <FormDescription>
              Every child field is required. Phone and email values are
              validated automatically.
            </FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="space-y-2">
        <p className="text-sm font-medium leading-none">Entries per response</p>
        <div className="flex flex-wrap items-start gap-2">
          <span className="pt-2 text-sm text-muted-foreground">From</span>
          <FormField
            control={formHook.control}
            name={MIN_ENTRIES_PATH}
            render={({ field }) => (
              <FormItem className="w-16 space-y-1">
                <FormControl>
                  <Input
                    type="number"
                    min={1}
                    max={maxEntries}
                    aria-label="Minimum entries"
                    className="bg-card text-center"
                    {...field}
                    onChange={(event) => {
                      const value = Number.parseInt(event.target.value, 10);
                      if (Number.isNaN(value)) return;
                      field.onChange(Math.max(1, Math.min(value, maxEntries)));
                    }}
                  />
                </FormControl>
                <FormMessage className="text-xs" />
              </FormItem>
            )}
          />
          <span className="pt-2 text-sm text-muted-foreground">to</span>
          <FormField
            control={formHook.control}
            name={MAX_ENTRIES_PATH}
            render={({ field }) => (
              <FormItem className="w-16 space-y-1">
                <FormControl>
                  <Input
                    type="number"
                    min={minEntries}
                    max={REPEATABLE_GROUP_MAX_ENTRIES}
                    aria-label="Maximum entries"
                    className="bg-card text-center"
                    {...field}
                    onChange={(event) => {
                      const value = Number.parseInt(event.target.value, 10);
                      if (Number.isNaN(value)) return;
                      field.onChange(
                        Math.max(
                          minEntries,
                          Math.min(value, REPEATABLE_GROUP_MAX_ENTRIES),
                        ),
                      );
                    }}
                  />
                </FormControl>
                <FormMessage className="text-xs" />
              </FormItem>
            )}
          />
          <span className="pt-2 text-sm text-muted-foreground">entries</span>
        </div>
        <p className="text-subtle-foreground text-sm">
          Respondents add {minEntries}–{maxEntries} entries. Groups are always
          required.
        </p>
      </div>

      <AlertDialog
        open={pendingRemoveIndex !== null}
        onOpenChange={(open) => {
          if (!open) setPendingRemoveIndex(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove {pendingChildFieldName || "this child field"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Existing submissions contain values for this child field. They
              stay stored in the responses; only new entries will stop asking
              for it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingRemoveIndex !== null) {
                  handleRemoveChildField(pendingRemoveIndex);
                }
                setPendingRemoveIndex(null);
              }}
            >
              Remove child field
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
