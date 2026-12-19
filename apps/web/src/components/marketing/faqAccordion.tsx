"use client";

import { cn } from "@/lib/utils";
import { type ReactNode, useId, useState } from "react";

type Props = {
  id?: string;
  index: number;
  question: string;
  defaultOpen?: boolean;
  children: ReactNode;
};

/**
 * transitions.dev "accordion expand" recipe (`.t-faq*` in transitions.css):
 * grid-rows collapse/expand + vertical chevron flip, styled for the marketing
 * FAQ list.
 */
export function MarketingFaqItem({
  id,
  index,
  question,
  defaultOpen = false,
  children,
}: Props) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();

  return (
    <div
      id={id}
      className={cn("t-faq group border-b-[1.25px] border-marketing-hair")}
      data-open={open ? "true" : "false"}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((current) => !current)}
        className="flex w-full cursor-pointer items-center justify-between gap-4 py-[18px] text-left font-display text-[16.5px] font-semibold leading-[1.3] text-marketing-ink transition-colors duration-200 hover:text-marketing-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marketing-blue-600 min-[900px]:py-[22px] min-[900px]:text-[18px] group-data-[open=true]:text-marketing-blue-700"
      >
        <span className="flex items-baseline">
          <span
            aria-hidden="true"
            className="mr-3.5 shrink-0 font-mono text-[11px] font-medium leading-none tracking-[0.06em] text-marketing-label"
          >
            {String(index + 1).padStart(2, "0")}
          </span>
          {question}
        </span>

        <span
          aria-hidden="true"
          className="relative size-7 shrink-0 rounded-full border-[1.25px] border-marketing-hair transition-[transform,border-color] [transition-duration:250ms] [transition-timing-function:cubic-bezier(0.65,0,0.35,1)] group-data-[open=true]:rotate-45 group-data-[open=true]:border-marketing-blue-300 motion-reduce:transition-none"
        >
          <span className="absolute left-1/2 top-1/2 h-0 w-[11px] -translate-x-1/2 -translate-y-1/2 border-t-[1.25px] border-marketing-ink" />
          <span className="absolute left-1/2 top-1/2 h-0 w-[11px] -translate-x-1/2 -translate-y-1/2 rotate-90 border-t-[1.25px] border-marketing-ink" />
        </span>
      </button>

      <div id={panelId} className="t-faq-panel">
        <div className="t-faq-panel-inner">
          <div className="max-w-[620px] pb-5 font-body text-[15px] leading-[1.65] text-marketing-muted min-[900px]:pb-6 min-[900px]:pr-11 min-[900px]:text-[15.5px]">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
