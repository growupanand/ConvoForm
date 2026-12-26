"use client";

import { Plus } from "lucide-react";
import { type ReactNode, useId, useState } from "react";

type Props = {
  id?: string;
  question: string;
  defaultOpen?: boolean;
  children: ReactNode;
};

/** Uses the "accordion expand" recipe (`.t-faq*` in transitions.css). */
export function MarketingFaqItem({
  id,
  question,
  defaultOpen = false,
  children,
}: Props) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();

  return (
    <div
      id={id}
      className="t-faq group border-b border-marketing-hair"
      data-open={open ? "true" : "false"}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center justify-between gap-6 py-5 text-left font-display text-lg font-semibold leading-tight tracking-[-0.015em] text-marketing-ink transition-colors duration-150 hover:text-marketing-blue-700"
      >
        {question}
        <Plus
          aria-hidden="true"
          className="size-5 shrink-0 text-marketing-blue-600 transition-transform duration-200 group-data-[open=true]:rotate-45 motion-reduce:transition-none"
        />
      </button>

      <div id={panelId} className="t-faq-panel">
        <div className="t-faq-panel-inner">
          <div className="max-w-[65ch] pb-6 font-body text-[0.9375rem] leading-[1.65] text-marketing-muted">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
