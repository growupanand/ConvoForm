import { cn } from "@/lib/utils";
import type { ReactNode } from "react";
import { Breadcrumb, PageTitle, Section, type Tone } from "./ui";

/** Opening band for every page below the landing page. */
export function PageHero({
  tone = "paper",
  breadcrumb,
  title,
  lead,
  actions,
  visual,
  className,
}: {
  tone?: Tone;
  breadcrumb?: ReadonlyArray<{ label: string; href?: string }>;
  title: ReactNode;
  lead: ReactNode;
  actions?: ReactNode;
  visual?: ReactNode;
  className?: string;
}) {
  const dark = tone === "night";

  return (
    <Section
      tone={tone}
      className={cn("border-t-0", className)}
      containerClassName="py-12 sm:py-16 lg:py-20"
    >
      {breadcrumb ? (
        <Breadcrumb
          items={breadcrumb}
          className={cn("mb-6", !dark && "text-marketing-text")}
        />
      ) : null}
      <div
        className={cn(
          visual &&
            "grid items-center gap-10 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-16",
        )}
      >
        <div className="min-w-0">
          <PageTitle className={visual ? undefined : "max-w-[18ch]"}>
            {title}
          </PageTitle>
          <p
            className={cn(
              "mt-5 max-w-[36rem] font-body text-[1.0625rem] leading-[1.6] sm:text-lg",
              dark ? "text-white/80" : "text-marketing-muted",
            )}
          >
            {lead}
          </p>
          {actions ? (
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              {actions}
            </div>
          ) : null}
        </div>
        {visual ? <div className="min-w-0">{visual}</div> : null}
      </div>
    </Section>
  );
}
