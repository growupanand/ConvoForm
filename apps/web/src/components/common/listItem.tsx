"use client";

import { useRef } from "react";

import { useFluidHoverListContext } from "@/components/common/fluidHoverList";
import { useRegisterFluidHoverItem } from "@/hooks/use-fluid-hover";
import { cn } from "@/lib/utils";

export function ListItem({
  children,
  active = false,
  index,
  className,
}: Readonly<{
  children: React.ReactNode;
  active?: boolean;
  index?: number;
  className?: string;
}>) {
  const context = useFluidHoverListContext();
  const ref = useRef<HTMLDivElement>(null);
  useRegisterFluidHoverItem(context?.registerItem, index, ref);

  return (
    <div
      ref={ref}
      className={cn(
        "relative py-1 px-2 align-middle",
        active ? "border-l-2 border-blue-500 bg-blue-50" : "",
        className,
      )}
    >
      {children}
    </div>
  );
}
