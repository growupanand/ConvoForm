import { MarketingFaqItem } from "@/components/marketing/faqAccordion";

import { FAQ_ITEMS } from "./content";

export function FaqSection() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="min-w-0 px-4 pb-[76px] pt-10 min-[900px]:pb-[112px]"
    >
      <div className="mx-auto min-w-0 max-w-[1160px]">
        <div className="text-center">
          <span className="inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-marketing-blue-600">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-marketing-blue-600"
            />
            FAQ
          </span>
          <h2
            id="faq-heading"
            className="mx-auto mt-3 max-w-[760px] font-display text-[clamp(32px,4.2vw,50px)] font-bold leading-[1.06] tracking-[-0.03em] text-marketing-ink"
          >
            Questions, answered
          </h2>
        </div>

        <div className="mx-auto mt-9 max-w-[820px] border-t-[1.25px] border-marketing-hair">
          {FAQ_ITEMS.map((item, index) => (
            <MarketingFaqItem
              key={item.id}
              id={item.id}
              index={index}
              question={item.question}
              defaultOpen={index === 0}
            >
              {item.answer}
            </MarketingFaqItem>
          ))}
        </div>
      </div>
    </section>
  );
}
