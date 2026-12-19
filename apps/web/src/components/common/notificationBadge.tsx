"use client";

import { cn } from "@/lib/utils";
import { type ReactNode, useEffect, useState } from "react";

type Props = {
  children: ReactNode;
  open?: boolean;
  inline?: boolean;
  className?: string;
  dotClassName?: string;
};

/**
 * transitions.dev "notification badge" recipe (`.t-badge*` in transitions.css).
 * Render inside a relatively positioned trigger; only the badge animates.
 */
export function NotificationBadge({
  children,
  open = true,
  inline = false,
  className,
  dotClassName,
}: Props) {
  // Start closed so mounting plays the slide-in + dot pop sequence.
  const [isOpen, setIsOpen] = useState(!open);

  useEffect(() => {
    if (!open) {
      setIsOpen(false);
      return;
    }
    const raf = window.requestAnimationFrame(() => setIsOpen(true));
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  return (
    <span
      className={cn("t-badge", inline && "t-badge-inline", className)}
      data-open={isOpen ? "true" : "false"}
      aria-hidden="true"
    >
      <span className="t-badge-dot">
        <span
          className={cn(
            "inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-none text-destructive-foreground",
            dotClassName,
          )}
        >
          {children}
        </span>
      </span>
    </span>
  );
}
