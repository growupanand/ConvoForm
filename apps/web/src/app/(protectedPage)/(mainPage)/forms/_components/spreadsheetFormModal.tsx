"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@convoform/ui";
import { FileSpreadsheet, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { createPortal } from "react-dom";

import { ColumnsStep } from "./spreadsheetFormModal/ColumnsStep";
import { ReviewStep } from "./spreadsheetFormModal/ReviewStep";
import { SourceStep } from "./spreadsheetFormModal/SourceStep";
import type { SpreadsheetWizardStep } from "./spreadsheetFormModal/types";
import { useSpreadsheetForm } from "./spreadsheetFormModal/useSpreadsheetForm";

const steps: Array<{ id: SpreadsheetWizardStep; label: string }> = [
  { id: "source", label: "Source" },
  { id: "select", label: "Columns" },
  { id: "review", label: "Review" },
];

export function SpreadsheetFormModal({
  open,
  setOpen,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const router = useRouter();
  const wizard = useSpreadsheetForm({
    open,
    setOpen,
    onCreated: (formId) => {
      router.push(`/forms/${formId}`);
    },
  });

  const { state } = wizard;
  const activeStepIndex = steps.findIndex((step) => step.id === state.step);
  const isBusy = wizard.isCreating || wizard.isLoadingPreview;

  useEffect(() => {
    if (!open) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [open]);

  return (
    <>
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div aria-hidden className="fixed inset-0 z-40 bg-black/80" />,
          document.body,
        )}

      <Dialog
        open={open}
        // The Google Picker is a separate top-level overlay. A modal Radix
        // dialog puts `pointer-events: none` on the body and traps focus,
        // which stops the Picker from scrolling or receiving clicks.
        modal={false}
        onOpenChange={
          wizard.isCreating
            ? undefined
            : (nextOpen) => {
                if (!nextOpen) wizard.handleClose();
                else setOpen(true);
              }
        }
      >
        <DialogContent
          className="max-h-[92vh] max-w-3xl overflow-y-auto"
          onPointerDownOutside={(event) => event.preventDefault()}
          onInteractOutside={(event) => event.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileSpreadsheet className="size-5 text-green-600" />
              Create form from spreadsheet
            </DialogTitle>
            <DialogDescription>
              Turn the columns you already track into a conversational form.
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center gap-2">
            {steps.map((step, index) => {
              const isActive = step.id === state.step;
              const isDone = activeStepIndex > index;
              return (
                <div key={step.id} className="flex items-center gap-2">
                  <div
                    className={`flex size-6 items-center justify-center rounded-full text-xs font-medium ${
                      isDone
                        ? "bg-green-600 text-white"
                        : isActive
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {index + 1}
                  </div>
                  <span
                    className={`text-sm ${isActive ? "font-medium" : "text-muted-foreground"}`}
                  >
                    {step.label}
                  </span>
                  {index < steps.length - 1 && (
                    <div className="mx-1 h-px w-6 bg-border sm:w-10" />
                  )}
                </div>
              );
            })}
          </div>

          {state.step === "source" && (
            <SourceStep
              state={state}
              isGoogleConnected={wizard.isGoogleConnected}
              isLoadingIntegrations={wizard.isLoadingIntegrations}
              isLoading={wizard.isLoadingPreview}
              onGoogleSelect={wizard.handleGoogleSelect}
              onExcelFile={wizard.handleExcelFile}
            />
          )}

          {state.step === "select" && (
            <ColumnsStep
              state={state}
              isLoading={wizard.isLoadingPreview}
              onTabChange={wizard.handleTabChange}
              onHeaderRowChange={wizard.handleHeaderRowChange}
              onReloadColumns={wizard.reloadColumns}
              onToggleColumn={wizard.toggleColumn}
              onUpdateColumn={wizard.updateColumn}
              onSelectAll={wizard.selectAllColumns}
              onBack={wizard.backToSource}
              onNext={wizard.goToReview}
            />
          )}

          {state.step === "review" && (
            <ReviewStep
              state={state}
              isCreating={wizard.isCreating}
              onFormNameChange={wizard.setFormName}
              onUpdateColumn={wizard.updateColumn}
              onBack={wizard.backToSelect}
              onCreate={wizard.createForm}
            />
          )}

          {state.step === "creating" && (
            <div className="flex flex-col items-center gap-3 py-12 text-center">
              <Loader2 className="size-8 animate-spin text-brand-600" />
              <p className="font-medium">Creating your form...</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                Saving the columns as fields and linking the spreadsheet. This
                can take a few seconds.
              </p>
            </div>
          )}

          {isBusy && state.step !== "creating" && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-3 animate-spin" />
              Reading the spreadsheet...
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
