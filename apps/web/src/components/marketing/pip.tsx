import {
  Companion,
  type CompanionMood,
} from "@/components/common/companion/companion";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

/** One short line from the site's character, beside a scene it explains. */
export function PipNote({
  children,
  mood,
  onDark = false,
  live = false,
  className,
}: {
  children: ReactNode;
  mood?: CompanionMood;
  onDark?: boolean;
  /** Announce the line when it changes. */
  live?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-3.5", className)}>
      <Companion size={38} mood={mood} onDark={onDark} />
      <p
        aria-live={live ? "polite" : undefined}
        className={cn(
          "min-w-0 max-w-[52ch] font-body text-[0.9375rem] leading-[1.45]",
          onDark ? "text-white/80" : "text-marketing-muted",
        )}
      >
        {children}
      </p>
    </div>
  );
}
