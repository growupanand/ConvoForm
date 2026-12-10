"use client";

import type {
  RepeatableGroupEntry,
  RepeatableGroupInputConfigSchema,
} from "@convoform/db/src/schema";
import {
  formatRepeatableGroupEntryCount,
  validateRepeatableGroupEntries,
} from "@convoform/db/src/schema";
import { Button, Input } from "@convoform/ui";
import { Check, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { cn } from "@/lib/utils";
import type { InputProps } from "./";

type Props = InputProps & {
  inputConfiguration: RepeatableGroupInputConfigSchema;
};

type DraftEntry = Record<string, string>;

// `destructive` resolves to red-500, which is 3.76:1 on white and fails for
// 12px copy. Keep the darker red for error text.
const ERROR_TEXT_CLASS = "text-xs font-medium text-red-600";

function createEmptyDraft(
  childFields: RepeatableGroupInputConfigSchema["childFields"],
): DraftEntry {
  return Object.fromEntries(
    childFields.map((childField) => [childField.name, ""]),
  );
}

function getInitials(value: string) {
  const words = value.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  return words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

function getEntryTitle(
  entry: RepeatableGroupEntry,
  childFields: RepeatableGroupInputConfigSchema["childFields"],
) {
  const firstValue = entry[childFields[0]?.name ?? ""];
  return firstValue?.trim() || "Entry";
}

function getEntrySubtitle(
  entry: RepeatableGroupEntry,
  childFields: RepeatableGroupInputConfigSchema["childFields"],
) {
  const subtitleField = childFields[1];
  if (!subtitleField) return "";
  return entry[subtitleField.name]?.trim() ?? "";
}

export function RepeatableGroupInput({
  currentField,
  inputConfiguration,
  submitAnswer,
}: Readonly<Props>) {
  const childFields = inputConfiguration.childFields;
  const maxEntries = inputConfiguration.maxEntries;
  const minEntries = inputConfiguration.minEntries;

  const [entries, setEntries] = useState<RepeatableGroupEntry[]>([]);
  const [draft, setDraft] = useState<DraftEntry>(() =>
    createEmptyDraft(childFields),
  );
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isReviewing, setIsReviewing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const sectionRef = useRef<HTMLElement>(null);
  const reviewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isReviewing) return;
    reviewRef.current?.focus();
  }, [isReviewing]);

  const focusElement = (selector: string) => {
    setTimeout(() => {
      sectionRef.current?.querySelector<HTMLElement>(selector)?.focus();
    }, 0);
  };

  const focusDraftInput = () => {
    focusElement("input");
  };

  const focusFirstInvalidInput = () => {
    focusElement('input[aria-invalid="true"]');
  };

  const isEditing = editingIndex !== null;
  const currentEntryNumber = isEditing
    ? editingIndex + 1
    : Math.min(entries.length + 1, maxEntries);
  const hasReachedMax = entries.length >= maxEntries;
  const hasMetMinimum = entries.length >= minEntries;
  const draftGridClassName =
    childFields.length === 1
      ? "grid-cols-1"
      : childFields.length === 3 || childFields.length === 5
        ? "grid-cols-1 sm:grid-cols-3"
        : "grid-cols-1 sm:grid-cols-2";

  const fixedHelperText = useMemo(
    () =>
      `Add ${formatRepeatableGroupEntryCount(inputConfiguration)}. Every field is required.`,
    [inputConfiguration],
  );

  const validateDraft = () => {
    // Validate the draft as a single entry; the min/max check belongs to the
    // whole group, not to this row.
    const result = validateRepeatableGroupEntries(
      { ...inputConfiguration, minEntries: 1, maxEntries },
      [draft],
    );

    if (result.isValid) {
      setErrors({});
      return true;
    }

    const nextErrors: Record<string, string> = {};
    for (const error of result.errors) {
      if (error.childName && !nextErrors[error.childName]) {
        nextErrors[error.childName] = error.message;
      }
    }
    setErrors(nextErrors);
    setStatusMessage(
      `${Object.keys(nextErrors).length} ${
        Object.keys(nextErrors).length === 1 ? "field needs" : "fields need"
      } attention.`,
    );
    focusFirstInvalidInput();
    return false;
  };

  const enterReview = (entryCount: number) => {
    setIsReviewing(true);
    setStatusMessage(
      `Reviewing ${entryCount} ${entryCount === 1 ? "entry" : "entries"}.`,
    );
  };

  const handleSaveEntry = () => {
    if (!validateDraft()) {
      return;
    }

    const normalizedEntry = Object.fromEntries(
      childFields.map((childField) => [
        childField.name,
        (draft[childField.name] ?? "").trim(),
      ]),
    );

    const nextEntries = [...entries];
    if (editingIndex !== null) {
      nextEntries[editingIndex] = normalizedEntry;
    } else {
      nextEntries.push(normalizedEntry);
    }

    setEntries(nextEntries);
    setDraft(createEmptyDraft(childFields));
    setEditingIndex(null);

    if (nextEntries.length >= maxEntries) {
      enterReview(nextEntries.length);
      return;
    }

    setStatusMessage(editingIndex !== null ? "Entry updated." : "Entry added.");
  };

  const handleEditEntry = (index: number) => {
    const entry = entries[index];
    if (!entry) return;

    setDraft({ ...createEmptyDraft(childFields), ...entry });
    setEditingIndex(index);
    setErrors({});
    setIsReviewing(false);
    setStatusMessage(`Editing entry ${index + 1}.`);
    focusDraftInput();
  };

  const handleRemoveEntry = (index: number) => {
    const remainingEntries = entries.length - 1;
    setEntries((current) =>
      current.filter((_, entryIndex) => entryIndex !== index),
    );

    if (editingIndex === index) {
      setDraft(createEmptyDraft(childFields));
      setEditingIndex(null);
      setErrors({});
    } else if (editingIndex !== null && index < editingIndex) {
      setEditingIndex(editingIndex - 1);
    }

    setStatusMessage(
      `Entry removed. ${remainingEntries} ${
        remainingEntries === 1 ? "entry" : "entries"
      } remaining.`,
    );

    if (remainingEntries === 0) {
      setIsReviewing(false);
    }

    const focusIndex = index < remainingEntries ? index : index - 1;
    if (focusIndex >= 0) {
      focusElement(`button[data-edit-entry-index="${focusIndex}"]`);
    } else {
      focusDraftInput();
    }
  };

  const handleCancelEdit = () => {
    setDraft(createEmptyDraft(childFields));
    setEditingIndex(null);
    setErrors({});
    if (entries.length >= maxEntries) {
      enterReview(entries.length);
      return;
    }
    setStatusMessage("Changes discarded.");
    focusDraftInput();
  };

  const handleContinue = async () => {
    if (!hasMetMinimum || isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    try {
      await submitAnswer(JSON.stringify(entries));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      ref={sectionRef}
      className="rounded-xl border bg-zinc-50 p-4 text-left lg:p-6"
    >
      <p
        className="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {statusMessage}
      </p>
      <div className="mb-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 className="break-words text-xl font-semibold text-foreground lg:text-2xl">
            {currentField?.fieldDescription || currentField?.fieldName}
          </h2>
          <span className="shrink-0 text-sm font-medium tabular-nums text-muted-foreground">
            {currentEntryNumber} of up to {maxEntries}
          </span>
        </div>
        <p className="mt-1 text-sm leading-5 text-muted-foreground">
          {fixedHelperText}
        </p>
      </div>

      {entries.length > 0 && (
        <ul className="mb-4 divide-y divide-border overflow-hidden rounded-lg border bg-card">
          {entries.map((entry, index) => {
            const title = getEntryTitle(entry, childFields);
            const subtitle = getEntrySubtitle(entry, childFields);

            return (
              <li
                // biome-ignore lint/suspicious/noArrayIndexKey: entries have no ids
                key={`${title}-${index}`}
                className="flex flex-wrap items-center gap-3 px-3 py-2.5"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                  {getInitials(title)}
                </span>
                <div className="min-w-0 grow">
                  <p className="truncate text-sm font-medium text-foreground">
                    {title}
                  </p>
                  {subtitle && (
                    <p className="truncate text-xs text-muted-foreground">
                      {subtitle}
                    </p>
                  )}
                </div>
                <div className="ml-auto flex shrink-0 items-center">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-10 text-muted-foreground hover:text-foreground"
                    data-edit-entry-index={index}
                    onClick={() => handleEditEntry(index)}
                    aria-label={`Edit ${title}`}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-10 text-muted-foreground hover:text-destructive"
                    onClick={() => handleRemoveEntry(index)}
                    aria-label={`Remove ${title}`}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {((!isReviewing && !hasReachedMax) || isEditing) && (
        <div>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {isEditing ? `Editing entry ${currentEntryNumber}` : "New entry"}
            </h3>
            {isEditing && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="-my-1 h-8"
                onClick={handleCancelEdit}
              >
                Cancel
              </Button>
            )}
          </div>

          <div className={cn("grid gap-3", draftGridClassName)}>
            {childFields.map((childField) => {
              const error = errors[childField.name];
              const inputId = `group-${currentField?.id ?? "field"}-${childField.name}`;

              return (
                <div key={childField.name} className="space-y-1.5">
                  <label
                    htmlFor={inputId}
                    className="text-sm font-medium text-foreground"
                  >
                    {childField.name}
                  </label>
                  <Input
                    id={inputId}
                    value={draft[childField.name] ?? ""}
                    type={
                      childField.inputType === "email"
                        ? "email"
                        : childField.inputType === "phone"
                          ? "tel"
                          : "text"
                    }
                    inputMode={
                      childField.inputType === "phone" ? "tel" : undefined
                    }
                    autoComplete={
                      childField.inputType === "email"
                        ? "email"
                        : childField.inputType === "phone"
                          ? "tel"
                          : "off"
                    }
                    aria-invalid={Boolean(error)}
                    aria-required="true"
                    aria-describedby={error ? `${inputId}-error` : undefined}
                    className={cn(
                      "h-10 bg-card text-base sm:text-sm",
                      error &&
                        "border-destructive focus-visible:ring-destructive",
                    )}
                    onChange={(event) => {
                      setDraft((current) => ({
                        ...current,
                        [childField.name]: event.target.value,
                      }));
                      if (error) {
                        setErrors((current) => {
                          const next = { ...current };
                          delete next[childField.name];
                          return next;
                        });
                      }
                    }}
                  />
                  {error && (
                    <p id={`${inputId}-error`} className={ERROR_TEXT_CLASS}>
                      {error}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-4 grid gap-2 sm:flex sm:items-center">
            <Button
              type="button"
              className="h-auto min-h-10 w-full whitespace-normal py-2 sm:w-auto"
              onClick={handleSaveEntry}
            >
              <Check className="mr-1.5 size-4 shrink-0" />
              {isEditing ? "Save changes" : "Save entry"}
            </Button>
            {hasMetMinimum && !isEditing && (
              <Button
                type="button"
                variant="outline"
                className="h-auto min-h-10 w-full whitespace-normal py-2 sm:w-auto"
                onClick={() => enterReview(entries.length)}
              >
                I'm done adding
              </Button>
            )}
          </div>
        </div>
      )}

      {isReviewing && (
        <div
          ref={reviewRef}
          tabIndex={-1}
          role="group"
          aria-label="Review entries"
          className="outline-none"
        >
          <div className="grid gap-2 sm:flex sm:items-center sm:justify-end">
            {!hasReachedMax && (
              <Button
                type="button"
                variant="outline"
                className="h-auto min-h-10 w-full whitespace-normal py-2 sm:w-auto"
                onClick={() => {
                  setIsReviewing(false);
                  setStatusMessage("Adding another entry.");
                  focusDraftInput();
                }}
              >
                <Plus className="mr-1.5 size-4 shrink-0" /> Add another
              </Button>
            )}
            <Button
              type="button"
              className="h-auto min-h-10 w-full whitespace-normal py-2 sm:w-auto"
              disabled={!hasMetMinimum || isSubmitting}
              onClick={() => void handleContinue()}
            >
              {isSubmitting ? "Sending..." : "Continue"}
            </Button>
          </div>
          {!hasMetMinimum && (
            <p className={`mt-2 ${ERROR_TEXT_CLASS}`}>
              Add at least {minEntries} {minEntries === 1 ? "entry" : "entries"}{" "}
              to continue.
            </p>
          )}
          {hasReachedMax && (
            <p className="mt-2 text-xs text-muted-foreground sm:text-right">
              You've reached the maximum of {maxEntries} entries.
            </p>
          )}
        </div>
      )}

      {hasReachedMax && !isReviewing && (
        <p className="mt-3 text-xs text-muted-foreground">
          You've reached the maximum of {maxEntries} entries. Continue when you
          are ready.
        </p>
      )}
    </section>
  );
}
