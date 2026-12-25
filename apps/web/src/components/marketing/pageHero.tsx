import { cn } from "@/lib/utils";
import type { ReactNode } from "react";
import { Breadcrumb, Container, PageTitle } from "./ui";

/** Opening band for every page below the landing page. */
export function PageHero({
  tone = "blue",
  breadcrumb,
  title,
  lead,
  actions,
  visual,
  className,
}: {
  tone?: "blue" | "night" | "sky" | "answer";
  breadcrumb?: ReadonlyArray<{ label: string; href?: string }>;
  title: ReactNode;
  lead: ReactNode;
  actions?: ReactNode;
  visual?: ReactNode;
  className?: string;
}) {
  const dark = tone === "blue" || tone === "night";

  return (
    <section
      data-tone={dark ? "dark" : "light"}
      className={cn(
        "py-12 sm:py-16 lg:py-20",
        tone === "blue" && "bg-marketing-blue-600 text-white",
        tone === "night" && "bg-marketing-night text-white",
        tone === "sky" && "bg-marketing-sky text-marketing-ink",
        tone === "answer" && "bg-marketing-answer text-marketing-ink",
        className,
      )}
    >
      <Container>
        {breadcrumb ? <Breadcrumb items={breadcrumb} className="mb-6" /> : null}
        <div
          className={cn(
            visual &&
              "grid items-center gap-10 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-16",
          )}
        >
          <div className="min-w-0">
            <PageTitle className={visual ? undefined : "max-w-[15ch]"}>
              {title}
            </PageTitle>
            <p
              className={cn(
                "mt-6 max-w-[38rem] font-body text-lg leading-[1.55] sm:text-xl",
                !dark && tone !== "answer" && "text-marketing-muted",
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
      </Container>
    </section>
  );
}
