"use client";

import { ConfirmAction } from "@/components/common/confirmAction";
import Spinner from "@/components/common/spinner";
import { useFormContext } from "@/components/formViewer/formContext";
import { useFormDesign } from "@/components/formViewer/formDesignContext";
import { cn } from "@/lib/utils";
import { api } from "@/trpc/react";
import {
  DEFAULT_FORM_DESIGN,
  FORM_SECTIONS_ENUMS,
  type FormSections,
} from "@convoform/db/src/schema/formDesigns/constants";
import { Button, Skeleton, toast } from "@convoform/ui";
import { AlertCircle, Loader2, Palette, RotateCcw, Save } from "lucide-react";
import { useEffect, useState } from "react";
import { BasicDesignCard } from "./basicDesignCard";
import {
  type FormDesignDraft,
  type FormDesignDraftMap,
  areFormDesignDraftsEqual,
  buildFormDesignDraft,
  createDefaultFormDesignDraft,
  toFormDesignPatch,
} from "./formDesignDraft";

type Props = {
  organizationId: string;
  formId: string;
};

const SCREEN_LABELS: Record<FormSections, string> = {
  [FORM_SECTIONS_ENUMS.landingScreen]: "Landing screen",
  [FORM_SECTIONS_ENUMS.questionsScreen]: "Questions screen",
  [FORM_SECTIONS_ENUMS.endingScreen]: "Ending screen",
  [FORM_SECTIONS_ENUMS.defaultScreen]: "Default screen",
};

export function FormDesignEditor({ organizationId, formId }: Readonly<Props>) {
  const { currentSection } = useFormContext();
  const {
    isLoadingFormDesign,
    defaultFormDesign,
    formDesigns,
    setPreviewFormDesigns,
  } = useFormDesign();

  const currentSectionFormDesign = formDesigns?.find(
    (formDesign) => formDesign.screenType === currentSection,
  );
  const isSectionSelected = (currentSection as string) !== "";

  const [drafts, setDrafts] = useState<FormDesignDraftMap>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const dirtySections = Object.keys(drafts) as FormSections[];
  const hasUnsavedChanges = dirtySections.length > 0;
  const showSaveButton = hasUnsavedChanges || isSaving;
  const showStatusStrip =
    !isSaving && (Boolean(saveError) || hasUnsavedChanges);

  const apiUtils = api.useUtils();

  const invalidateDesignQueries = async () => {
    await Promise.all([
      apiUtils.formDesign.getAll.invalidate({ formId }),
      apiUtils.form.getPublishState.invalidate({ formId }),
    ]);
  };

  const patchFormDesign = api.formDesign.patch.useMutation();
  const createFormDesign = api.formDesign.create.useMutation({
    onSuccess: () => {
      void invalidateDesignQueries();
    },
  });

  const handleCreateDefaultFormDesign = async () => {
    if (!isSectionSelected) {
      return;
    }

    const createPromise = createFormDesign.mutateAsync({
      formId,
      organizationId,
      screenType: currentSection,
      ...DEFAULT_FORM_DESIGN,
    });
    toast.promise(createPromise, {
      loading: "Initializing design...",
      success: "Form design initialized!",
      error: "Failed to initialized form design!",
    });
  };

  useEffect(() => {
    if (
      !isLoadingFormDesign &&
      !currentSectionFormDesign &&
      isSectionSelected
    ) {
      void handleCreateDefaultFormDesign();
    }
  }, [
    currentSectionFormDesign,
    currentSection,
    isLoadingFormDesign,
    isSectionSelected,
  ]);

  // Push unsaved drafts into the viewer context so the form preview updates
  // immediately, before anything is persisted.
  useEffect(() => {
    setPreviewFormDesigns(drafts);
  }, [drafts, setPreviewFormDesigns]);

  useEffect(() => {
    return () => {
      setPreviewFormDesigns({});
    };
  }, [setPreviewFormDesigns]);

  useEffect(() => {
    if (!hasUnsavedChanges) {
      return;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  if (!isSectionSelected) {
    return null;
  }

  if (isLoadingFormDesign) {
    return <FormDesignEditorSkeleton />;
  }

  if (!currentSectionFormDesign) {
    return (
      <div className="text-muted-foreground flex items-center gap-2 px-5">
        <Spinner size="sm" />
        Initializing design...
      </div>
    );
  }

  const storedDraft = buildFormDesignDraft(currentSectionFormDesign);
  const currentDraft = drafts[currentSection] ?? storedDraft;

  const handleChangeDraft = (
    updater: (current: FormDesignDraft) => FormDesignDraft,
  ) => {
    const section = currentSection;
    setSaveError(null);
    setDrafts((previous) => {
      const previousDraft = previous[section];
      const nextDraft = updater(previousDraft ?? storedDraft);

      if (areFormDesignDraftsEqual(nextDraft, storedDraft)) {
        if (!previousDraft) {
          return previous;
        }
        const nextDrafts = { ...previous };
        delete nextDrafts[section];
        return nextDrafts;
      }

      return { ...previous, [section]: nextDraft };
    });
  };

  const isDefaultScreen = currentSection === FORM_SECTIONS_ENUMS.defaultScreen;
  const isUsingDefaultDesign =
    !isDefaultScreen && currentDraft.useDefaultDesign;

  const handleResetDesign = () => {
    if (isDefaultScreen) {
      handleChangeDraft((current) =>
        createDefaultFormDesignDraft(current.useDefaultDesign),
      );
      return;
    }

    handleChangeDraft((current) => ({ ...current, useDefaultDesign: true }));
  };

  const handleDiscardChanges = () => {
    if (isSaving) {
      return;
    }
    setSaveError(null);
    setDrafts({});
  };

  const handleSaveChanges = async () => {
    if (isSaving || !hasUnsavedChanges) {
      return;
    }

    const updates = dirtySections.flatMap((screenType) => {
      const draft = drafts[screenType];
      const row = formDesigns?.find(
        (design) => design.screenType === screenType,
      );
      if (!draft || !row?.id) {
        return [];
      }
      return [{ screenType, id: row.id, draft }];
    });

    if (updates.length === 0) {
      setSaveError("Couldn't save design. Try again.");
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    try {
      const updatedRows = await Promise.all(
        updates.map(({ id, draft }) =>
          patchFormDesign.mutateAsync({
            id,
            ...toFormDesignPatch(draft),
          }),
        ),
      );

      const updatedById = new Map(
        updatedRows
          .filter((row): row is NonNullable<typeof row> => Boolean(row))
          .map((row) => [row.id, row]),
      );

      // Keep the preview on the saved values while the queries refresh.
      apiUtils.formDesign.getAll.setData({ formId }, (existing) =>
        existing?.map((row) => updatedById.get(row.id) ?? row),
      );

      setDrafts((previous) => {
        const next = { ...previous };
        for (const { screenType } of updates) {
          delete next[screenType];
        }
        return next;
      });

      await invalidateDesignQueries();
    } catch {
      await invalidateDesignQueries().catch(() => undefined);
      setSaveError("Couldn't save design. Try again.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="form-design-header flex shrink-0 flex-col gap-2 px-2 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <Palette className="size-4 shrink-0" aria-hidden="true" />
            <span className="text-sm font-semibold">Form Design</span>
            <span aria-hidden="true" className="text-muted-foreground/50">
              /
            </span>
            <span className="truncate text-xs text-muted-foreground">
              {SCREEN_LABELS[currentSection]}
            </span>
          </div>
          <button
            type="button"
            aria-label="Reset to default look"
            disabled={isUsingDefaultDesign || isSaving}
            onClick={handleResetDesign}
            className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RotateCcw className="size-3.5" />
          </button>
        </div>

        {showStatusStrip && (
          <div
            className={cn(
              "flex min-h-8 items-center justify-between gap-2 rounded-lg bg-muted/70 px-2.5 py-1.5",
              showSaveButton && "mb-1",
            )}
          >
            <p
              role="status"
              aria-live="polite"
              data-testid="design-save-status"
              className="flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-foreground"
            >
              {saveError ? (
                <>
                  <AlertCircle className="size-3.5 shrink-0 text-destructive" />
                  <span className="truncate text-destructive">{saveError}</span>
                </>
              ) : (
                <>
                  <span
                    aria-hidden="true"
                    className="size-1.5 shrink-0 rounded-full bg-amber-500"
                  />
                  <span className="truncate">
                    Unsaved design changes
                    {dirtySections.length > 1
                      ? ` · ${dirtySections.length} screens`
                      : ""}
                  </span>
                </>
              )}
            </p>

            {hasUnsavedChanges && !isSaving && (
              <ConfirmAction
                onConfirm={handleDiscardChanges}
                title="Discard unsaved design changes?"
                description="The preview will go back to the last saved design. This cannot be undone."
                confirmText="Discard changes"
                cancelText="Keep editing"
              >
                <button
                  type="button"
                  data-testid="design-discard-changes"
                  className="shrink-0 text-[11px] font-medium text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  Discard
                </button>
              </ConfirmAction>
            )}
          </div>
        )}

        {showSaveButton && (
          <Button
            type="button"
            size="sm"
            data-testid="design-save-changes"
            disabled={isSaving}
            onClick={() => void handleSaveChanges()}
            className="h-9 w-full gap-2"
          >
            {isSaving ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            {isSaving ? "Saving design..." : "Save design"}
          </Button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <BasicDesignCard
          draft={currentDraft}
          onChangeDraft={handleChangeDraft}
          isSavingFormDesign={isSaving}
          currentSection={currentSection}
          defaultFormDesign={defaultFormDesign}
        />
      </div>
    </div>
  );
}

FormDesignEditor.Skeleton = FormDesignEditorSkeleton;

export function FormDesignEditorSkeleton() {
  return (
    <div className="px-5">
      <div className="font-medium text-lg mb-4">
        <Skeleton className="h-6 w-24" />
      </div>
      <div className="space-y-8">
        <div className="space-y-3">
          <Skeleton className="h-5 w-20" />
          <Skeleton className="h-10 w-full" />
          <div className="grid grid-cols-2 gap-2">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        </div>
        <div className="space-y-3">
          <Skeleton className="h-5 w-16" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
        <div className="space-y-3">
          <Skeleton className="h-5 w-14" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    </div>
  );
}
