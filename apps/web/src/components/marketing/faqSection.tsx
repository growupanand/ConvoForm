import type { ReactNode } from "react";
import { MarketingFaqItem } from "./faqAccordion";
import { Container, SectionTitle } from "./ui";

export type FaqEntry = { id?: string; question: string; answer: ReactNode };

/** Pair with `createFaqPageJsonLd(items)` so both always say the same thing. */
export function FaqSection({
  items,
  title = "Questions people ask first",
}: { items: ReadonlyArray<FaqEntry>; title?: string }) {
  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="scroll-mt-16 bg-marketing-paper py-16 sm:py-20 lg:py-28"
    >
      <Container className="grid gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-16">
        <SectionTitle id="faq-heading">{title}</SectionTitle>
        <div className="min-w-0 border-t border-marketing-hair">
          {items.map((item, index) => (
            <MarketingFaqItem
              key={item.question}
              id={item.id}
              question={item.question}
              defaultOpen={index === 0}
            >
              {item.answer}
            </MarketingFaqItem>
          ))}
        </div>
      </Container>
    </section>
  );
}
