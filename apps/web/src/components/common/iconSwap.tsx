import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

type Props = {
  state: "a" | "b";
  first: ReactNode;
  second: ReactNode;
  className?: string;
};

/**
 * transitions.dev "icon swap" recipe (`.t-icon-swap` in transitions.css).
 * Stacks two icons in one grid cell and cross-fades/scales them by state.
 */
export function IconSwap({ state, first, second, className }: Props) {
  return (
    <span
      className={cn("t-icon-swap", className)}
      data-state={state}
      aria-hidden="true"
    >
      <span className="t-icon flex items-center justify-center" data-icon="a">
        {first}
      </span>
      <span className="t-icon flex items-center justify-center" data-icon="b">
        {second}
      </span>
    </span>
  );
}
