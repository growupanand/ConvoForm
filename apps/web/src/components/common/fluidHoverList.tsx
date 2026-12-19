"use client";

import { type ReactNode, createContext, useContext, useRef } from "react";

import { FluidHoverHighlight } from "@/components/fluid-hover-highlight";
import {
  type FluidHoverActiveStore,
  useFluidHover,
} from "@/hooks/use-fluid-hover";

type FluidHoverListContextValue = {
  activeStore: FluidHoverActiveStore;
  registerItem: (index: number, element: HTMLElement | null) => void;
};

const FluidHoverListContext = createContext<FluidHoverListContextValue | null>(
  null,
);

export function useFluidHoverListContext() {
  return useContext(FluidHoverListContext);
}

/**
 * One shared highlight for a vertical list of rows. Rows register themselves
 * through `ListItem`'s `index` prop; the highlight springs between row rects
 * on `spring.fast` instead of each row painting its own `:hover` fill.
 */
export function FluidHoverList({
  children,
  className,
}: Readonly<{ children: ReactNode; className?: string }>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const hover = useFluidHover(containerRef, { axis: "y" });

  return (
    <FluidHoverListContext.Provider
      value={{
        activeStore: hover.activeStore,
        registerItem: hover.registerItem,
      }}
    >
      <div ref={containerRef} {...hover.handlers} className="relative">
        <FluidHoverHighlight hover={hover} className="rounded-md" />
        <div className={className}>{children}</div>
      </div>
    </FluidHoverListContext.Provider>
  );
}
