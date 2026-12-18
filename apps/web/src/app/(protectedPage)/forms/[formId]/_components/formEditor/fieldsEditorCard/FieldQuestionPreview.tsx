"use client";

import { Button, Skeleton } from "@convoform/ui";
import { RefreshCw, Sparkles } from "lucide-react";
import type { FieldQuestionPreviewController } from "./useFieldQuestionPreview";

type Props = {
  controller: FieldQuestionPreviewController;
  isFormBusy: boolean;
};

export function FieldQuestionPreview({ controller, isFormBusy }: Props) {
  const { isOpen, state, canPreview, isStale, preview, regenerate } =
    controller;
  const isLoading = state.status === "loading";
  const showQuestion = canPreview && Boolean(state.question);
  const showSkeleton = isLoading && !showQuestion;
  const showEmptyHint = isOpen && !canPreview;
  const showError = !isLoading && state.status === "error";
  const showStaleHint = !isLoading && state.status === "ready" && isStale;
  const showResultActions =
    !isLoading && (state.status === "ready" || state.status === "error");

  return (
    <div className="mt-2 space-y-2.5">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="h-8 gap-1.5 rounded-md px-2.5 text-xs font-medium"
        disabled={isFormBusy || isLoading}
        onClick={preview}
        data-testid="preview-field-question"
      >
        <Sparkles className="size-3.5" aria-hidden="true" />
        Preview question
      </Button>

      {isOpen && (
        <div
          className="rounded-lg border border-border bg-muted/30 p-3"
          aria-live="polite"
          data-testid="field-question-preview"
        >
          {showEmptyHint && (
            <p className="text-sm text-muted-foreground">
              Add a field name and description to preview the question.
            </p>
          )}

          {showSkeleton && (
            <div
              className="space-y-2 py-0.5"
              data-testid="field-question-preview-skeleton"
            >
              <Skeleton className="h-3.5 w-full" />
              <Skeleton className="h-3.5 w-4/5" />
            </div>
          )}

          {showError && (
            <p role="alert" className="text-sm text-red-600">
              {state.error ?? "Could not generate a preview question."}
            </p>
          )}

          {showQuestion && (
            <p
              className={`whitespace-pre-line text-sm leading-relaxed text-foreground ${
                state.status === "error" ? "mt-2" : ""
              }`}
              data-testid="field-question-preview-text"
            >
              {state.question}
            </p>
          )}

          {isLoading && showQuestion && (
            <p
              className="mt-1 text-xs text-muted-foreground"
              data-testid="field-question-preview-updating"
            >
              Updating question...
            </p>
          )}

          {showStaleHint && (
            <p
              className="mt-1 text-xs text-muted-foreground"
              data-testid="field-question-preview-stale"
            >
              Showing the last generated question. Leave the field to update it.
            </p>
          )}

          {showResultActions && (
            <div className="mt-2.5 flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="h-7 gap-1.5 px-2 text-xs font-medium text-muted-foreground hover:text-foreground"
                disabled={isFormBusy}
                onClick={regenerate}
                data-testid="regenerate-field-question"
              >
                <RefreshCw className="size-3" aria-hidden="true" />
                Regenerate
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
