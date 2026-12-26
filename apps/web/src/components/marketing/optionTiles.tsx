"use client";

import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
import { useRef } from "react";

export type Option<Id extends string> = {
  id: Id;
  label: string;
  icon: LucideIcon;
};

/** One choice out of a few, shown as a row of tiles. Arrow keys move it. */
export function OptionTiles<Id extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: ReadonlyArray<Option<Id>>;
  value: Id;
  onChange: (id: Id) => void;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={ref}
      role="radiogroup"
      aria-label={label}
      className={cn("grid auto-cols-fr grid-flow-col gap-1", className)}
      onKeyDown={(event) => {
        const move =
          event.key === "ArrowRight" || event.key === "ArrowDown"
            ? 1
            : event.key === "ArrowLeft" || event.key === "ArrowUp"
              ? -1
              : 0;
        if (!move) return;
        event.preventDefault();
        const at = options.findIndex((option) => option.id === value);
        const next = (at + move + options.length) % options.length;
        const option = options[next];
        if (!option) return;
        onChange(option.id);
        ref.current?.querySelectorAll("button")[next]?.focus();
      }}
    >
      {options.map((option) => {
        const on = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(option.id)}
            className={cn(
              "flex min-h-[3.75rem] flex-col items-center justify-center gap-1.5 rounded-lg border px-1 font-body text-[0.8125rem] leading-none transition-colors duration-150",
              on
                ? "border-marketing-ink bg-marketing-paper font-medium text-marketing-ink"
                : "border-transparent text-marketing-text hover:bg-marketing-paper hover:text-marketing-ink",
            )}
          >
            <option.icon
              className={cn("size-4", on && "text-marketing-blue-600")}
              aria-hidden="true"
            />
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
