import type { ReactNode } from "react";

/** The frame around the demo's live responses. */
export function DemoResponsesShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-xl border border-marketing-hair bg-marketing-paper">
      <div className="flex h-12 shrink-0 items-center gap-2.5 border-b border-marketing-hair px-5 font-body">
        <span
          aria-hidden="true"
          className="size-2 rounded-full bg-marketing-blue-600"
        />
        <h3 className="text-sm font-medium text-marketing-ink">
          Live Form Responses
        </h3>
        <span className="ml-auto text-[0.8125rem] text-marketing-text">
          Most recent
        </span>
      </div>
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
}
