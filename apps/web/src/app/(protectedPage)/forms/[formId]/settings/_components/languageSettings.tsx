"use client";

import {
  type Form,
  type FormField,
  type LanguageCode,
  SUPPORTED_LANGUAGES,
  getLanguageInfo,
  getTranslationStatus,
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Switch,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  toast,
} from "@convoform/ui";
import { useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronUp,
  Lock,
  MoreHorizontal,
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { PermissionFieldset } from "@/components/common/readOnlyAccess";
import { api } from "@/trpc/react";
import { TranslationsEditor } from "./translationsEditor";

type FormWithFields = Form & { formFields: FormField[] };

type LanguageSummary = {
  translated: number;
  missing: number;
  outdated: number;
  total: number;
};

function getLanguageMark(code: LanguageCode) {
  return code === "hi" ? "हि" : code.toUpperCase();
}

function getStatusDisplay(summary: LanguageSummary) {
  if (summary.total === 0) {
    return {
      desktop: "No text to translate",
      mobile: "No text to translate",
      hasAttention: false,
    };
  }

  const progress = `${summary.translated}/${summary.total} translated`;
  const attention = [
    summary.missing > 0 ? `${summary.missing} missing` : null,
    summary.outdated > 0 ? `${summary.outdated} outdated` : null,
  ].filter((value): value is string => Boolean(value));

  if (attention.length === 0) {
    return { desktop: progress, mobile: progress, hasAttention: false };
  }

  return {
    desktop: `${progress} · ${attention.join(" · ")}`,
    mobile: attention.join(" · "),
    hasAttention: true,
  };
}

export function LanguageSettings({ formId }: { formId: string }) {
  const queryClient = useQueryClient();
  const didInitializeOpenRef = useRef(false);
  const [openLanguage, setOpenLanguage] = useState<LanguageCode | null>(null);
  const [translatingLanguage, setTranslatingLanguage] =
    useState<LanguageCode | null>(null);
  const [confirmLanguage, setConfirmLanguage] = useState<LanguageCode | null>(
    null,
  );

  const { data: form, isLoading } = api.form.getDraftWithFields.useQuery({
    id: formId,
  });

  useEffect(() => {
    didInitializeOpenRef.current = false;
    setOpenLanguage(null);
    setConfirmLanguage(null);
    setTranslatingLanguage(null);
  }, [formId]);

  const invalidateForm = async () => {
    await queryClient.invalidateQueries({ queryKey: [["form"]] });
  };

  const updateLanguageSettings = api.form.updateLanguageSettings.useMutation({
    onSuccess: async () => {
      await invalidateForm();
    },
    onError: (error) => {
      toast.error(error.message || "Unable to save language settings");
    },
  });

  const translateWithAI = api.form.translateWithAI.useMutation({
    onSuccess: async (result) => {
      await invalidateForm();
      toast.success(
        result.translatedCount > 0
          ? `Translated ${result.translatedCount} ${
              result.translatedCount === 1 ? "string" : "strings"
            }`
          : "Everything is already translated",
      );
    },
    onError: (error) => {
      toast.error(error.message || "Unable to translate the form");
    },
    onSettled: () => {
      setTranslatingLanguage(null);
    },
  });

  const enabledLanguages = (form?.enabledLanguages ?? []) as LanguageCode[];
  const defaultLanguage = (form?.defaultLanguage ?? "en") as LanguageCode;
  const defaultLanguageInfo =
    getLanguageInfo(defaultLanguage) ?? SUPPORTED_LANGUAGES[0];
  const additionalLanguages = SUPPORTED_LANGUAGES.filter(
    (language) => language.code !== defaultLanguage,
  );

  const languageStatuses = useMemo(() => {
    const statuses = new Map<LanguageCode, LanguageSummary>();
    if (!form) return statuses;

    for (const language of enabledLanguages) {
      const status = getTranslationStatus(form, form.formFields, language);
      statuses.set(language, {
        translated: status.counts.ok,
        missing: status.counts.missing,
        outdated: status.counts.outdated,
        total:
          status.counts.ok + status.counts.missing + status.counts.outdated,
      });
    }

    return statuses;
  }, [form, enabledLanguages]);

  useEffect(() => {
    if (!form || form.id !== formId) return;

    if (!didInitializeOpenRef.current) {
      didInitializeOpenRef.current = true;
      setOpenLanguage(enabledLanguages[0] ?? null);
      return;
    }

    if (openLanguage && !enabledLanguages.includes(openLanguage)) {
      setOpenLanguage(null);
    }
  }, [form, formId, enabledLanguages, openLanguage]);

  if (isLoading) {
    return (
      <div className="overflow-hidden rounded-xl border bg-background">
        <div className="flex items-center gap-3 border-b px-5 py-3.5">
          <Skeleton className="size-8 rounded-md" />
          <div className="space-y-1.5">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-3 w-12" />
          </div>
        </div>
        <div className="flex items-center gap-3 px-5 py-3.5">
          <Skeleton className="size-8 rounded-md" />
          <div className="space-y-1.5">
            <Skeleton className="h-3.5 w-16" />
            <Skeleton className="h-3 w-36" />
          </div>
        </div>
      </div>
    );
  }

  if (!form) {
    return null;
  }

  const formWithFields = form as FormWithFields;
  const defaultLanguageLocked = enabledLanguages.length > 0;

  const saveLanguageSettings = async (
    nextDefault: LanguageCode,
    nextEnabled: LanguageCode[],
  ) => {
    try {
      await updateLanguageSettings.mutateAsync({
        formId,
        defaultLanguage: nextDefault,
        enabledLanguages: nextEnabled,
      });
      return true;
    } catch {
      // The mutation's onError already shows a toast.
      return false;
    }
  };

  const handleToggleLanguage = async (
    language: LanguageCode,
    enabled: boolean,
  ) => {
    const nextEnabled = enabled
      ? [...enabledLanguages, language]
      : enabledLanguages.filter((candidate) => candidate !== language);

    const saved = await saveLanguageSettings(defaultLanguage, nextEnabled);
    if (!saved) return;

    if (enabled) {
      setOpenLanguage(language);
    } else if (openLanguage === language) {
      setOpenLanguage(null);
    }
  };

  const handleDefaultLanguageChange = async (value: string) => {
    await saveLanguageSettings(value as LanguageCode, enabledLanguages);
  };

  const handleTranslate = (
    language: LanguageCode,
    mode: "missingAndOutdated" | "all",
  ) => {
    setTranslatingLanguage(language);
    translateWithAI.mutate({ formId, language, mode });
  };

  return (
    <div className="overflow-hidden rounded-xl border bg-background">
      <div className="flex items-center justify-between gap-4 border-b px-5 py-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-[11px] font-semibold text-muted-foreground">
            {getLanguageMark(defaultLanguage)}
          </span>
          <div className="flex min-w-0 items-baseline gap-2">
            <p className="truncate text-sm font-medium">
              {defaultLanguageInfo.nativeName}
            </p>
            <p className="text-xs text-muted-foreground">Default</p>
          </div>
        </div>

        {defaultLanguageLocked ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Default language locked. Turn off every additional language to change it."
                className="inline-flex rounded-sm text-muted-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Lock className="size-3.5" aria-hidden="true" />
              </button>
            </TooltipTrigger>
            <TooltipContent>
              Turn off every additional language to change the default.
            </TooltipContent>
          </Tooltip>
        ) : (
          <PermissionFieldset permissions={{ form: ["update"] }}>
            <Select
              value={defaultLanguage}
              onValueChange={(value) => void handleDefaultLanguageChange(value)}
              disabled={updateLanguageSettings.isPending}
            >
              <SelectTrigger
                className="h-8 w-36 text-xs"
                aria-label="Default language"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SUPPORTED_LANGUAGES.map((language) => (
                  <SelectItem key={language.code} value={language.code}>
                    {language.nativeName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </PermissionFieldset>
        )}
      </div>

      {additionalLanguages.map((language) => {
        const isEnabled = enabledLanguages.includes(language.code);
        const isOpen = openLanguage === language.code;
        const isTranslating = translatingLanguage === language.code;
        const summary = languageStatuses.get(language.code);
        const status = summary ? getStatusDisplay(summary) : null;

        return (
          <div key={language.code} className="border-b last:border-b-0">
            <div className="flex items-center justify-between gap-4 px-5 py-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md border bg-background text-sm font-semibold">
                  {getLanguageMark(language.code)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {language.nativeName}
                  </p>
                  {isEnabled && status && (
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                      {status.hasAttention && (
                        <span
                          className="size-1.5 shrink-0 rounded-full bg-amber-500"
                          aria-hidden="true"
                        />
                      )}
                      <span className="hidden sm:inline">{status.desktop}</span>
                      <span className="whitespace-nowrap sm:hidden">
                        {status.mobile}
                      </span>
                    </p>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <PermissionFieldset permissions={{ form: ["update"] }}>
                  <Switch
                    id={`language-${language.code}`}
                    checked={isEnabled}
                    disabled={updateLanguageSettings.isPending}
                    onCheckedChange={(checked) =>
                      void handleToggleLanguage(language.code, checked)
                    }
                    aria-label={`Enable ${language.name}`}
                  />
                </PermissionFieldset>
                {isEnabled && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    onClick={() =>
                      setOpenLanguage(isOpen ? null : language.code)
                    }
                    aria-expanded={isOpen}
                    aria-controls={`translations-${language.code}`}
                    aria-label={
                      isOpen ? "Hide translations" : "Show translations"
                    }
                  >
                    {isOpen ? (
                      <ChevronUp className="size-4" />
                    ) : (
                      <ChevronDown className="size-4" />
                    )}
                  </Button>
                )}
              </div>
            </div>

            {isEnabled && isOpen && (
              <div id={`translations-${language.code}`} className="border-t">
                <PermissionFieldset permissions={{ form: ["update"] }}>
                  <div className="flex items-center justify-end gap-1 border-b bg-muted/20 px-4 py-2">
                    <Button
                      type="button"
                      size="sm"
                      className="h-8"
                      onClick={() =>
                        handleTranslate(language.code, "missingAndOutdated")
                      }
                      disabled={isTranslating || translateWithAI.isPending}
                    >
                      <Sparkles className="mr-1.5 size-3.5" />
                      {isTranslating ? "Translating…" : "Translate missing"}
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          aria-label="More translation actions"
                          disabled={isTranslating}
                        >
                          <MoreHorizontal className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          className="cursor-pointer"
                          disabled={isTranslating}
                          onSelect={() => setConfirmLanguage(language.code)}
                        >
                          Re-translate all
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  <TranslationsEditor
                    formId={formId}
                    form={formWithFields}
                    language={language.code}
                  />
                </PermissionFieldset>
              </div>
            )}

            <AlertDialog
              open={confirmLanguage === language.code}
              onOpenChange={(open) => {
                if (!open) setConfirmLanguage(null);
              }}
            >
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    Re-translate all {language.name} text?
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    This overwrites every manual edit for this language.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => {
                      handleTranslate(language.code, "all");
                      setConfirmLanguage(null);
                    }}
                  >
                    Re-translate all
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        );
      })}
    </div>
  );
}
