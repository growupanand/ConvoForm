export type FieldQuestionPreviewRequestReason = "blur" | "manual";

export type FieldQuestionPreviewGateInput = {
  reason: FieldQuestionPreviewRequestReason;
  isOpen: boolean;
  canPreview: boolean;
  contentKey: string;
  lastSuccessKey: string | null;
  inFlightKey: string | null;
};

/**
 * Decides whether an explicit user action should ask the preview endpoint for a
 * question. Typing is not a reason: `blur` (leaving the name or description
 * field) and `manual` (the Regenerate button) are the only triggers, so a
 * keystroke can never reach the request path.
 */
export function shouldRequestFieldQuestionPreview(
  input: FieldQuestionPreviewGateInput,
): boolean {
  if (!input.isOpen) {
    return false;
  }
  if (!input.canPreview) {
    return false;
  }
  if (input.inFlightKey === input.contentKey) {
    return false;
  }
  if (input.reason === "manual") {
    return true;
  }
  return input.lastSuccessKey !== input.contentKey;
}
