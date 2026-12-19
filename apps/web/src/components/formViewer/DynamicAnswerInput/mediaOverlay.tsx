"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { createPortal } from "react-dom";

const DEFAULT_DIALOG_CLASS =
  "fixed left-0 top-0 z-50 flex h-[100dvh] w-full flex-col bg-black text-white";

type Props = {
  ariaLabel: string;
  announcement?: string;
  className?: string;
  onEscape?: () => void;
  children: ReactNode;
};

/**
 * Shared full-screen camera/review dialog shell. Owns the portal, body scroll
 * lock, Tab focus trap and optional Escape handling for both media fields.
 */
export function FullScreenMediaDialog({
  ariaLabel,
  announcement,
  className,
  onEscape,
  children,
}: Readonly<Props>) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const hasEscapeRef = useRef(Boolean(onEscape));
  const onEscapeRef = useRef(onEscape);
  hasEscapeRef.current = Boolean(onEscape);
  onEscapeRef.current = onEscape;

  // Lock the page behind the dialog so a stray scroll cannot move the form
  // while the camera is live.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!hasEscapeRef.current) {
          return;
        }
        event.preventDefault();
        onEscapeRef.current?.();
        return;
      }

      if (event.key !== "Tab") {
        return;
      }

      const dialog = dialogRef.current;
      if (!dialog) {
        return;
      }

      const focusables = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), video[controls], [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0);

      if (focusables.length === 0) {
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!first || !last) {
        return;
      }

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  if (typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      className={className ?? DEFAULT_DIALOG_CLASS}
    >
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
      {children}
    </div>,
    document.body,
  );
}
