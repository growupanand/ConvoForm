import { cn } from "@/lib/utils";
import type { ReactNode } from "react";
import { PipNote } from "./pip";
import { Lead, SectionTitle } from "./ui";

/** Heading on the left, one short paragraph and a link on the right. */
export function SectionIntro({
  id,
  title,
  children,
  link,
  pip,
  onDark = false,
  className,
}: {
  id: string;
  title: ReactNode;
  children: ReactNode;
  link?: ReactNode;
  /** A line from the site's character. Use it once or twice a page. */
  pip?: ReactNode;
  onDark?: boolean;
  className?: string;
}) {
  return (
    <div className={className}>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-16">
        <SectionTitle id={id} className="max-w-[20ch]">
          {title}
        </SectionTitle>
        <div className="lg:pt-1.5">
          <Lead className={cn(onDark && "text-white/75 sm:text-white/75")}>
            {children}
          </Lead>
          {link ? <div className="mt-4">{link}</div> : null}
        </div>
      </div>
      {pip ? (
        <PipNote mood="happy" onDark={onDark} className="mt-8">
          {pip}
        </PipNote>
      ) : null}
    </div>
  );
}
