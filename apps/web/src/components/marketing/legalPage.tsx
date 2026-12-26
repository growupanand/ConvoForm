import { cn } from "@/lib/utils";
import {
  Children,
  type ReactElement,
  type ReactNode,
  isValidElement,
} from "react";

import { LegalToc } from "./legalToc";
import { Container, PageTitle } from "./ui";

const legalArticleClass = cn(
  "font-body text-[1.0625rem] leading-[1.75] text-marketing-muted",
  "[&_p]:mt-4",
  "[&_ul]:mt-4 [&_ul]:grid [&_ul]:list-disc [&_ul]:gap-2.5 [&_ul]:pl-5 [&_li]:marker:text-marketing-blue-600",
  "[&_strong]:font-semibold [&_strong]:text-marketing-ink",
  "[&_div_a]:text-marketing-blue-700 [&_div_a]:underline [&_div_a]:underline-offset-4 [&_div_a]:[overflow-wrap:anywhere]",
  "[&_h3]:mt-7 [&_h3]:font-display [&_h3]:text-[1.375rem] [&_h3]:font-semibold [&_h3]:leading-tight [&_h3]:text-marketing-ink",
);

type LegalSectionProps = {
  id: string;
  title: string;
  children: ReactNode;
};

export function LegalSection({ id, title, children }: LegalSectionProps) {
  return (
    <section
      id={id}
      className="scroll-mt-24 border-t border-marketing-hair py-9 first:border-t-0 first:pt-0"
    >
      <h2 className="font-display text-3xl font-semibold leading-tight tracking-[-0.015em] text-marketing-ink">
        <a
          href={`#${id}`}
          className="rounded-sm hover:underline hover:underline-offset-4"
        >
          {title}
        </a>
      </h2>
      <div className="mt-1">{children}</div>
    </section>
  );
}

function isLegalSection(
  child: ReactNode,
): child is ReactElement<LegalSectionProps> {
  return isValidElement(child) && child.type === LegalSection;
}

type LegalPageProps = {
  title: string;
  lastUpdated: string;
  lastUpdatedLabel: string;
  children: ReactNode;
};

export function LegalPage({
  title,
  lastUpdated,
  lastUpdatedLabel,
  children,
}: LegalPageProps) {
  const sections = Children.toArray(children)
    .filter(isLegalSection)
    .map((section) => ({ id: section.props.id, title: section.props.title }));

  return (
    <main id="top" className="min-w-0">
      <section className="bg-marketing-mist py-12 sm:py-16">
        <Container>
          <PageTitle>{title}</PageTitle>
          <p className="mt-5 font-body text-marketing-muted">
            Last updated <time dateTime={lastUpdated}>{lastUpdatedLabel}</time>
          </p>
        </Container>
      </section>

      <Container className="grid grid-cols-1 pb-24 pt-8 min-[900px]:grid-cols-[240px_minmax(0,68ch)] min-[900px]:gap-[72px] min-[900px]:pt-14">
        <LegalToc sections={sections} variant="desktop" />

        <div className="min-w-0">
          <LegalToc sections={sections} variant="mobile" />
          <article className={legalArticleClass}>{children}</article>
        </div>
      </Container>
    </main>
  );
}
