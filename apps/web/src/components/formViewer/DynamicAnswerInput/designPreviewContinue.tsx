"use client";

import type { UseConvoFormReturnType } from "@/hooks/useConvoForm";
import { cn } from "@/lib/utils";
import { Button } from "@convoform/ui";
import { useFormContext } from "../formContext";
import { getPrimaryButtonClasses } from "../formDesignStyles";

type Props = {
  submitAnswer: UseConvoFormReturnType["submitAnswer"];
  className?: string;
};

/**
 * Design preview only: step past an input whose real control is intentionally
 * inert in the editor (file upload, video recording, photo capture) without
 * starting an upload or calling the conversation API.
 */
export function DesignPreviewContinueButton({
  submitAnswer,
  className,
}: Readonly<Props>) {
  const { t, currentFormDesign } = useFormContext();

  return (
    <Button
      type="button"
      data-testid="design-preview-continue"
      className={cn(
        className,
        ...getPrimaryButtonClasses(currentFormDesign.theme),
      )}
      onClick={() => void submitAnswer("Design preview sample answer")}
    >
      {t("ask.designPreview.continue")}
    </Button>
  );
}
