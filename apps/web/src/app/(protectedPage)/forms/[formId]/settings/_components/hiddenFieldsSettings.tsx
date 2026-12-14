"use client";

import {
  MAX_HIDDEN_FIELDS,
  hiddenFieldNameSchema,
} from "@convoform/db/src/schema";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Skeleton,
  toast,
} from "@convoform/ui";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Info, Plus, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { api } from "@/trpc/react";

type HiddenFieldsCardProps = {
  hiddenFields: string[];
  onChange: (hiddenFields: string[]) => void;
  disabled?: boolean;
  isSaving?: boolean;
  bulkLinksHref?: string;
};

/**
 * Presentational card shared by the settings page and visual previews.
 * The add field validates here; persistence lives in HiddenFieldsSettings.
 */
export function HiddenFieldsCard({
  hiddenFields,
  onChange,
  disabled,
  isSaving,
  bulkLinksHref,
}: HiddenFieldsCardProps) {
  const [newField, setNewField] = useState("");
  const [error, setError] = useState<string | null>(null);
  const atLimit = hiddenFields.length >= MAX_HIDDEN_FIELDS;

  const handleAdd = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled || atLimit) return;

    const parsed = hiddenFieldNameSchema.safeParse(newField);
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Enter a valid hidden field name",
      );
      return;
    }

    if (hiddenFields.includes(parsed.data)) {
      setError("That hidden field already exists.");
      return;
    }

    onChange([...hiddenFields, parsed.data]);
    setNewField("");
    setError(null);
  };

  const handleRemove = (name: string) => {
    if (disabled) return;
    onChange(hiddenFields.filter((hiddenField) => hiddenField !== name));
    setError(null);
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="text-base font-semibold">
              Hidden fields
            </CardTitle>
            <CardDescription>
              Capture URL parameters from share links. Respondents never see
              these fields.
            </CardDescription>
          </div>
          <span className="font-mono text-xs text-muted-foreground">
            {isSaving
              ? "Saving…"
              : `${hiddenFields.length}/${MAX_HIDDEN_FIELDS}`}
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {hiddenFields.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No hidden fields yet. Add a parameter name below to capture it from
            share links.
          </p>
        ) : (
          <ul className="divide-y overflow-hidden rounded-md border">
            {hiddenFields.map((name) => (
              <li
                key={name}
                className="flex min-w-0 items-center justify-between gap-3 px-3 py-2"
              >
                <span className="flex min-w-0 items-center gap-1 font-mono text-sm">
                  <span aria-hidden="true" className="text-muted-foreground">
                    ?
                  </span>
                  <span className="truncate">{name}</span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8 shrink-0 text-muted-foreground hover:text-foreground"
                  aria-label={`Remove ${name}`}
                  onClick={() => handleRemove(name)}
                  disabled={disabled}
                >
                  <X className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}

        <form
          onSubmit={handleAdd}
          className="flex flex-col gap-2 sm:flex-row"
          noValidate
        >
          <Label htmlFor="new-hidden-field" className="sr-only">
            Hidden field name
          </Label>
          <Input
            id="new-hidden-field"
            value={newField}
            onChange={(event) => {
              setNewField(event.target.value);
              setError(null);
            }}
            placeholder="e.g. advisor_code"
            className="font-mono"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            disabled={disabled || atLimit}
            aria-invalid={error ? true : undefined}
            aria-describedby={
              error ? "hidden-field-error" : "hidden-field-helper"
            }
          />
          <Button
            type="submit"
            variant="outline"
            className="w-full sm:w-auto"
            disabled={disabled || atLimit || newField.trim().length === 0}
          >
            <Plus className="size-4" />
            Add
          </Button>
        </form>

        {error && (
          <p id="hidden-field-error" className="text-xs text-destructive">
            {error}
          </p>
        )}

        <p id="hidden-field-helper" className="text-xs text-muted-foreground">
          Lowercase letters, numbers and underscores. Up to {MAX_HIDDEN_FIELDS}{" "}
          fields. Other URL parameters are ignored.
        </p>

        <div className="flex gap-2 rounded-md bg-subtle p-3 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" />
          <p>
            Values come from the share link, so anyone with the link can change
            them. Treat them as attribution hints, not proof of identity.
          </p>
        </div>

        {bulkLinksHref && hiddenFields.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
            <p className="text-xs text-muted-foreground">
              Need one link per row?
            </p>
            <Button variant="outline" size="sm" asChild>
              <Link href={bulkLinksHref}>
                Generate in bulk
                <ArrowRight className="ms-1 size-4" />
              </Link>
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function HiddenFieldsSettings({ formId }: { formId: string }) {
  const queryClient = useQueryClient();
  const { data: form, isLoading } = api.form.getOne.useQuery({ id: formId });
  const [draft, setDraft] = useState<string[] | null>(null);
  const [persisted, setPersisted] = useState<string[] | null>(null);
  const persistedRef = useRef<string[] | null>(null);

  useEffect(() => {
    if (!form || draft !== null) return;
    const initial = form.hiddenFields ?? [];
    persistedRef.current = initial;
    setDraft(initial);
    setPersisted(initial);
  }, [form, draft]);

  const updateHiddenFields = api.form.patch.useMutation({
    onSuccess: (_data, variables) => {
      const saved = variables.hiddenFields ?? [];
      persistedRef.current = saved;
      setPersisted(saved);
      queryClient.invalidateQueries({ queryKey: [["form"]] });
      queryClient.invalidateQueries({ queryKey: [["form", "getOne"]] });
    },
    onError: () => {
      toast.error("Unable to save hidden fields");
      const previous = persistedRef.current;
      if (previous) {
        setDraft(previous);
        setPersisted(previous);
      }
    },
  });

  useEffect(() => {
    if (draft === null || persisted === null) return;
    if (arraysEqual(draft, persisted)) return;
    if (updateHiddenFields.isPending) return;

    updateHiddenFields.mutate({ id: formId, hiddenFields: draft });
  }, [draft, persisted, formId, updateHiddenFields.isPending]);

  if (!isLoading && !form) {
    return null;
  }

  if (isLoading || draft === null) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-4 w-64" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-24 w-full" />
        </CardContent>
      </Card>
    );
  }

  return (
    <HiddenFieldsCard
      hiddenFields={draft}
      onChange={setDraft}
      isSaving={updateHiddenFields.isPending}
      bulkLinksHref={`/forms/${formId}/settings/bulk-links`}
    />
  );
}

function arraysEqual(left: string[], right: string[]) {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}
