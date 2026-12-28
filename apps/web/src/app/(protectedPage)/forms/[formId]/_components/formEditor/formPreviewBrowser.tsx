"use client";

import type { MouseEvent } from "react";

import BrowserWindow from "@/components/common/browserWindow";
import Spinner from "@/components/common/spinner";
import {
  type PreviewMode,
  useFormContext,
} from "@/components/formViewer/formContext";
import { useFormDesign } from "@/components/formViewer/formDesignContext";
import { getFormSubmissionLink } from "@/lib/url";
import { api } from "@/trpc/react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@convoform/ui";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Sparkles,
} from "lucide-react";
import { FormPreview } from "./formPreview";
import styles from "./formPreviewBrowser.module.css";

type Props = {
  noToolbar?: boolean;
  formId: string;
  previewMode?: PreviewMode;
  onPreviewModeChange?: (mode: PreviewMode) => void;
};

const previewSegmentClass =
  "inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-transparent px-2.5 text-sm font-medium leading-none text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1";

const previewActiveSegmentClass =
  "inline-flex h-8 cursor-help items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-background px-2.5 text-sm font-medium leading-none text-foreground ring-1 ring-inset ring-border/70";

export default function FormPreviewBrowser({
  noToolbar,
  formId,
  previewMode = "design",
  onPreviewModeChange,
}: Readonly<Props>) {
  const {
    setCurrentSection,
    currentSection,
    convoFormHook,
    selectPreviewField,
    form: activeForm,
  } = useFormContext();
  const { getCurrentSectionFormDesign } = useFormDesign();

  const activeFormDesign = getCurrentSectionFormDesign(currentSection);
  const browserPageBackgroundColor = activeFormDesign.backgroundColor;

  const {
    isLoading,
    data: savedForm,
    refetch,
  } = api.form.getDraftWithFields.useQuery({
    id: formId,
  });

  const formViewLink = savedForm ? getFormSubmissionLink(savedForm.id) : "";
  const refreshPreview = async () => {
    await refetch();
    setCurrentSection("landing-screen");
  };

  const isDesignPreview = previewMode === "design";
  const formFields = activeForm.formFields ?? [];
  const currentFieldId = convoFormHook.currentFieldId;
  const currentStepValue =
    currentSection === "ending-screen"
      ? "ending-screen"
      : currentSection === "questions-screen"
        ? currentFieldId
          ? `field:${currentFieldId}`
          : formFields[0]
            ? `field:${formFields[0].id}`
            : "welcome-screen"
        : "welcome-screen";
  const selectedFieldIndex = formFields.findIndex(
    (field) => `field:${field.id}` === currentStepValue,
  );
  const selectedField =
    selectedFieldIndex >= 0 ? formFields[selectedFieldIndex] : undefined;

  const handleStepChange = (value: string) => {
    if (value === "welcome-screen") {
      setCurrentSection("landing-screen");
      return;
    }

    if (value === "ending-screen") {
      setCurrentSection("ending-screen");
      return;
    }

    if (value.startsWith("field:")) {
      const fieldId = value.slice("field:".length);
      selectPreviewField?.(fieldId);
      setCurrentSection("questions-screen");
    }
  };

  const handleSelectStep = (
    value: string,
    event: MouseEvent<HTMLButtonElement>,
  ) => {
    handleStepChange(value);
    event.currentTarget.closest("details")?.removeAttribute("open");
  };

  return (
    <BrowserWindow
      onRefresh={refreshPreview}
      link={noToolbar ? undefined : formViewLink}
      hideCopyButton
      backgroundColor={browserPageBackgroundColor}
      chromeControls={
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {isDesignPreview && formFields.length > 0 && (
            <div className={styles.selector}>
              <details className={styles.details}>
                <summary
                  className={styles.trigger}
                  data-testid="preview-step-picker"
                >
                  <span className={styles.path}>
                    <span className={styles.root}>Form</span>
                    <ChevronRight className={styles.sep} aria-hidden="true" />
                    {currentStepValue === "welcome-screen" ? (
                      <span className={styles.current}>Landing screen</span>
                    ) : currentStepValue === "ending-screen" ? (
                      <span className={styles.current}>Ending screen</span>
                    ) : (
                      <>
                        <span className={styles.mid}>Questions</span>
                        <ChevronRight
                          className={styles.sep}
                          aria-hidden="true"
                        />
                        <span className={styles.mid}>
                          {selectedFieldIndex + 1} of {formFields.length}
                        </span>
                        <ChevronRight
                          className={styles.sep}
                          aria-hidden="true"
                        />
                        <span className={styles.current}>
                          {selectedField?.fieldName ||
                            `Question ${selectedFieldIndex + 1}`}
                        </span>
                      </>
                    )}
                  </span>
                  <ChevronDown className={styles.chevron} aria-hidden="true" />
                </summary>
                <div className={styles.panel}>
                  <div className={styles.section}>
                    <p className={styles.label}>Start</p>
                    <button
                      type="button"
                      className={`${styles.item} ${styles.itemScreen} ${
                        currentStepValue === "welcome-screen"
                          ? styles.itemActive
                          : ""
                      }`}
                      onClick={(event) =>
                        handleSelectStep("welcome-screen", event)
                      }
                    >
                      <span className={styles.title}>Landing screen</span>
                      <span className={styles.meta}>Form intro</span>
                      {currentStepValue === "welcome-screen" && (
                        <Check className={styles.check} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <div className={styles.section}>
                    <p className={styles.label}>Questions</p>
                    {formFields.map((field, index) => {
                      const value = `field:${field.id}`;
                      const isActive = currentStepValue === value;
                      return (
                        <button
                          key={field.id}
                          type="button"
                          className={`${styles.item} ${
                            isActive ? styles.itemActive : ""
                          }`}
                          onClick={(event) => handleSelectStep(value, event)}
                        >
                          <span className={styles.index}>
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          <span className={styles.title}>
                            {field.fieldName || `Question ${index + 1}`}
                          </span>
                          <span className={styles.meta}>
                            {index + 1} of {formFields.length}
                          </span>
                          {isActive && (
                            <Check
                              className={styles.check}
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <div className={styles.section}>
                    <p className={styles.label}>Finish</p>
                    <button
                      type="button"
                      className={`${styles.item} ${styles.itemScreen} ${
                        currentStepValue === "ending-screen"
                          ? styles.itemActive
                          : ""
                      }`}
                      onClick={(event) =>
                        handleSelectStep("ending-screen", event)
                      }
                    >
                      <span className={styles.title}>Ending screen</span>
                      <span className={styles.meta}>
                        After the last question
                      </span>
                      {currentStepValue === "ending-screen" && (
                        <Check className={styles.check} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              </details>
            </div>
          )}

          <div
            className="inline-flex flex-none items-center gap-0.5 rounded-lg bg-emphasis p-0.5"
            role="group"
            aria-label="Preview mode"
          >
            {isDesignPreview ? (
              <>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span
                      className={previewActiveSegmentClass}
                      data-testid="sample-questions-badge"
                    >
                      Sample questions
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="max-w-xs">
                    Sample questions are built from the current draft fields.
                    The real wording comes from the AI and differs per
                    respondent.
                  </TooltipContent>
                </Tooltip>
                {onPreviewModeChange && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        className={previewSegmentClass}
                        onClick={() => onPreviewModeChange("ai")}
                      >
                        <Sparkles className="size-4" aria-hidden="true" />
                        Test with AI
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" className="max-w-xs">
                      Preview the real AI questions for this form. The wording
                      can differ for each respondent.
                    </TooltipContent>
                  </Tooltip>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  className={previewSegmentClass}
                  onClick={() => onPreviewModeChange?.("design")}
                >
                  <ArrowLeft className="size-4" aria-hidden="true" />
                  Back to design preview
                </button>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className={previewActiveSegmentClass}>
                      Test with AI
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="max-w-xs">
                    You are previewing the real AI questions. The wording can
                    differ for each respondent.
                  </TooltipContent>
                </Tooltip>
              </>
            )}
          </div>
        </div>
      }
    >
      <div className="w-full h-full container" data-testid="form-preview">
        {isLoading ? (
          <Spinner label="Loading form..." />
        ) : (
          <FormPreview form={activeForm} validationForm={savedForm} />
        )}
      </div>
    </BrowserWindow>
  );
}
