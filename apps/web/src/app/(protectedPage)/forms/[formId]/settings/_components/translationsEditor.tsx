"use client";

import {
  type Form,
  type FormField,
  type FormTranslationKey,
  type LanguageCode,
  type TranslatableString,
  collectTranslatableStrings,
  getLanguageName,
  getTranslationStatus,
  getTranslationValue,
} from "@convoform/db/src/schema";
import { Badge, Input, Textarea, toast } from "@convoform/ui";
import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert, Loader2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { api } from "@/trpc/react";

type FormWithFields = Form & { formFields: FormField[] };

type Props = {
  formId: string;
  form: FormWithFields;
  language: LanguageCode;
};

const FORM_KEY_LABELS: Record<FormTranslationKey, string> = {
  welcomeScreenTitle: "Title",
  welcomeScreenMessage: "Message",
  welcomeScreenCTALabel: "Button",
  customEndScreenMessage: "Message",
  endScreenCTALabel: "Button",
  organizationName: "Organization",
};

const FIELD_KEY_LABELS = {
  fieldName: "Label",
  fieldDescription: "Description",
  placeholder: "Placeholder",
  lowLabel: "Low",
  highLabel: "High",
  prefix: "Prefix",
  suffix: "Suffix",
  helpText: "Help text",
} as const;

type TranslationGroup = {
  id: string;
  title: string;
  strings: TranslatableString[];
};

function getGroupId(string: TranslatableString) {
  if (string.target.kind === "form") {
    if (
      string.target.key === "customEndScreenMessage" ||
      string.target.key === "endScreenCTALabel"
    ) {
      return "end-screen";
    }
    if (string.target.key === "organizationName") return "header";
    return "welcome-screen";
  }

  if (
    string.target.kind === "field" ||
    string.target.kind === "fieldConfig" ||
    string.target.kind === "option" ||
    string.target.kind === "childField"
  ) {
    return `field:${string.target.fieldId}`;
  }

  return "other";
}

function getGroupTitle(groupId: string, form: FormWithFields) {
  if (groupId === "welcome-screen") return "Welcome screen";
  if (groupId === "end-screen") return "End screen";
  if (groupId === "header") return "Header";

  const fieldId = groupId.startsWith("field:") ? groupId.slice(6) : null;
  const field = form.formFields.find((candidate) => candidate.id === fieldId);
  return field?.fieldName ?? "Field";
}

function getStringLabel(string: TranslatableString) {
  switch (string.target.kind) {
    case "form":
      return FORM_KEY_LABELS[string.target.key];
    case "field":
    case "fieldConfig":
      return FIELD_KEY_LABELS[string.target.key];
    case "option":
      return "Option";
    case "childField":
      return "Group label";
  }
}

export function TranslationsEditor({ form, formId, language }: Props) {
  const queryClient = useQueryClient();
  const [pendingPath, setPendingPath] = useState<string | null>(null);

  const updateTranslations = api.form.updateTranslations.useMutation({
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [["form"]] });
    },
    onError: (error) => {
      toast.error(error.message || "Unable to save translation");
    },
  });

  const strings = useMemo(
    () => collectTranslatableStrings(form, form.formFields),
    [form],
  );
  const status = useMemo(
    () => getTranslationStatus(form, form.formFields, language),
    [form, language],
  );
  const languageName = getLanguageName(language);

  const groups = useMemo(() => {
    const byGroup = new Map<string, TranslationGroup>();

    for (const string of strings) {
      const groupId = getGroupId(string);
      const group = byGroup.get(groupId) ?? {
        id: groupId,
        title: getGroupTitle(groupId, form),
        strings: [],
      };
      group.strings.push(string);
      byGroup.set(groupId, group);
    }

    return Array.from(byGroup.values());
  }, [form, strings]);

  const handleSave = async (path: string, value: string) => {
    const currentValue = getTranslationValue(form, language, path) ?? "";
    if (value === currentValue) return;

    setPendingPath(path);
    try {
      await updateTranslations.mutateAsync({
        formId,
        language,
        patch: { [path]: value },
      });
    } catch {
      // The mutation's onError already shows a toast.
    } finally {
      setPendingPath(null);
    }
  };

  if (strings.length === 0) {
    return (
      <p className="px-4 py-6 text-sm text-muted-foreground">
        This form has no respondent-visible text to translate yet.
      </p>
    );
  }

  return (
    <div>
      {groups.map((group) => (
        <div key={group.id} className="border-b last:border-b-0">
          <h3 className="px-4 pb-2 pt-4 text-xs font-semibold">
            {group.title}
          </h3>
          <div className="divide-y border-t">
            {group.strings.map((string) => (
              <TranslationRow
                key={string.path}
                string={string}
                value={getTranslationValue(form, language, string.path) ?? ""}
                languageName={languageName}
                isOutdated={status.byPath[string.path] === "outdated"}
                isSaving={pendingPath === string.path}
                onSave={(nextValue) => void handleSave(string.path, nextValue)}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function TranslationRow({
  string,
  value,
  languageName,
  isOutdated,
  isSaving,
  onSave,
}: {
  string: TranslatableString;
  value: string;
  languageName: string;
  isOutdated: boolean;
  isSaving: boolean;
  onSave: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const isShort = string.text.length <= 36;
  const label = getStringLabel(string);

  return (
    <div className="grid gap-2 px-4 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:items-start md:gap-6">
      <div className="min-w-0">
        <div className="flex min-h-5 items-center gap-2">
          <p className="text-[11px] font-medium text-muted-foreground">
            {label}
          </p>
          {isOutdated && (
            <Badge
              variant="customWarning"
              className="h-5 gap-1 px-1.5 text-[10px] font-medium"
            >
              <CircleAlert className="size-3" />
              Outdated
            </Badge>
          )}
          {isSaving && (
            <Loader2
              className="size-3 animate-spin text-muted-foreground"
              aria-label="Saving translation"
            />
          )}
        </div>
        <p className="mt-0.5 whitespace-pre-line break-words text-sm leading-5 text-foreground">
          {string.text}
        </p>
      </div>

      <div className="min-w-0">
        <label className="sr-only" htmlFor={`translation-${string.path}`}>
          {languageName} translation for {label}
        </label>
        {isShort ? (
          <Input
            id={`translation-${string.path}`}
            value={draft}
            maxLength={string.maxLength}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={() => onSave(draft.trim())}
            disabled={isSaving}
            placeholder={`Add ${languageName} translation`}
            className="h-9 bg-background text-sm"
          />
        ) : (
          <Textarea
            id={`translation-${string.path}`}
            value={draft}
            rows={Math.min(4, Math.max(2, Math.ceil(draft.length / 55)))}
            maxLength={string.maxLength}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={() => onSave(draft.trim())}
            disabled={isSaving}
            placeholder={`Add ${languageName} translation`}
            className="min-h-[58px] resize-none bg-background text-sm"
          />
        )}
      </div>
    </div>
  );
}
