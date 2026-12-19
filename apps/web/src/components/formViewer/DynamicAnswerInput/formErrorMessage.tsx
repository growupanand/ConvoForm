"use client";

import { cn } from "@/lib/utils";
import { useFormField } from "@convoform/ui";

type Props = {
  className?: string;
};

/**
 * Always-mounted error message for the transitions.dev error shake recipe
 * (`.t-error-msg`); visibility is driven by the wrapping `.t-input-wrap`'s
 * `.is-error` class.
 */
export function DynamicFormErrorMessage({ className }: Props) {
  const { error, formMessageId } = useFormField();
  const message = error ? String(error.message ?? "") : "";

  return (
    <p
      id={formMessageId}
      role="status"
      aria-live="polite"
      className={cn(
        "t-error-msg text-destructive text-sm font-medium",
        className,
      )}
    >
      {message}
    </p>
  );
}
