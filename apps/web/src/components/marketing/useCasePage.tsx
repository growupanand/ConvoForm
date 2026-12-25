import { JsonLd } from "@/components/common/jsonLd";
import { ClosingCta } from "@/components/marketing/closingCta";
import { FaqSection } from "@/components/marketing/faqSection";
import { PageHero } from "@/components/marketing/pageHero";
import {
  ButtonLink,
  CheckList,
  Exchange,
  type ExchangeMessage,
  Lead,
  RegisterButton,
  Section,
  SectionTitle,
  inlineLinkClass,
} from "@/components/marketing/ui";
import {
  demoPath,
  typeformComparePath,
  useCasesPath,
} from "@/lib/marketingPaths";
import { createFaqPageJsonLd } from "@/lib/structuredData";
import Link from "next/link";
import type { ReactNode } from "react";

export type UseCaseContent = {
  name: string;
  tone: "blue" | "night" | "answer";
  title: string;
  lead: string;
  ctaLabel: string;
  heroExchange: {
    messages: ReadonlyArray<ExchangeMessage>;
    field: string;
    saved: string;
  };
  problem: { title: string; paragraphs: ReadonlyArray<string> };
  /** Unclear answers, the question each one earns, and the saved value. */
  clarifications: ReadonlyArray<{
    typed: string;
    asks: string;
    saved: string;
  }>;
  steps: {
    title: string;
    items: ReadonlyArray<{ title: string; body: string }>;
  };
  fields: {
    title: string;
    intro: string;
    items: ReadonlyArray<{
      name: string;
      ask: string;
      why: string;
      example: string;
    }>;
    note?: string;
  };
  /** The finished record, shown the way the owner reads it. */
  record: {
    title: string;
    lead: string;
    items: ReadonlyArray<{ key: string; value: string; highlighted?: boolean }>;
  };
  available: ReadonlyArray<string>;
  notIncluded: ReadonlyArray<string>;
  article?: { title: string; body: string; quote: string; href: string };
  faqTitle: string;
  faqs: ReadonlyArray<{ question: string; answer: string }>;
  closing: string;
};

export function UseCasePage({
  content,
  extra,
}: { content: UseCaseContent; extra?: ReactNode }) {
  const dark = content.tone !== "answer";

  return (
    <main className="min-w-0">
      <JsonLd data={createFaqPageJsonLd(content.faqs)} />

      <PageHero
        tone={content.tone}
        breadcrumb={[
          { label: "Use cases", href: useCasesPath },
          { label: content.name },
        ]}
        title={content.title}
        lead={content.lead}
        actions={
          <>
            <RegisterButton variant={dark ? "answer" : "ink"}>
              {content.ctaLabel}
            </RegisterButton>
            <ButtonLink
              href={demoPath}
              variant={dark ? "outlineDark" : "outline"}
            >
              Try a sample form
            </ButtonLink>
          </>
        }
        visual={<Exchange {...content.heroExchange} />}
      />

      <Section labelledBy="why-heading" id="why">
        <div className="grid gap-6 lg:grid-cols-2 lg:gap-16">
          <SectionTitle id="why-heading">{content.problem.title}</SectionTitle>
          <div className="grid gap-4">
            {content.problem.paragraphs.map((paragraph) => (
              <Lead key={paragraph}>{paragraph}</Lead>
            ))}
          </div>
        </div>

        <table className="mt-12 block w-full border-collapse text-left font-body sm:table">
          <caption className="sr-only">
            Unclear answers, the follow-up each one gets, and what is saved
          </caption>
          <thead className="hidden sm:table-header-group">
            <tr className="border-b border-marketing-hair text-sm text-marketing-text">
              <th scope="col" className="w-1/4 py-3 pr-6 font-medium">
                They type
              </th>
              <th scope="col" className="py-3 pr-6 font-medium">
                ConvoForm asks
              </th>
              <th scope="col" className="w-1/3 py-3 font-medium">
                You see
              </th>
            </tr>
          </thead>
          <tbody className="block sm:table-row-group">
            {content.clarifications.map((row) => (
              <tr
                key={row.typed}
                className="block border-b border-marketing-hair py-6 sm:table-row sm:py-0"
              >
                <th
                  scope="row"
                  className="block pr-6 font-display text-2xl font-semibold leading-tight sm:table-cell sm:py-7 sm:align-top"
                >
                  “{row.typed}”
                </th>
                <td className="mt-3 block pr-6 leading-[1.55] text-marketing-muted sm:table-cell sm:py-7 sm:align-top">
                  {row.asks}
                </td>
                <td className="mt-3 block sm:table-cell sm:py-7 sm:align-top">
                  <mark className="box-decoration-clone rounded-md bg-marketing-answer-soft px-2 py-0.5 font-semibold leading-[1.6] text-marketing-ink">
                    {row.saved}
                  </mark>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 font-body text-sm text-marketing-text">
          Illustrative examples. Follow-ups are written by AI, so the wording
          varies.
        </p>
      </Section>

      <Section tone="sky" labelledBy="fields-heading">
        <div className="grid gap-6 lg:grid-cols-2 lg:items-end lg:gap-16">
          <SectionTitle id="fields-heading">
            {content.fields.title}
          </SectionTitle>
          <Lead>{content.fields.intro}</Lead>
        </div>
        <ul className="mt-10 overflow-hidden rounded-3xl bg-marketing-paper">
          {content.fields.items.map((field) => (
            <li
              key={field.name}
              className="grid gap-x-8 gap-y-2 border-b border-marketing-hair-soft p-6 last:border-b-0 sm:px-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,5fr)_minmax(0,4fr)]"
            >
              <h3 className="font-display text-2xl font-semibold leading-tight">
                {field.name}
              </h3>
              <div className="font-body leading-[1.55]">
                <p>{field.ask}</p>
                <p className="mt-1 text-[0.9375rem] text-marketing-muted">
                  {field.why}
                </p>
              </div>
              <p className="font-body text-[0.9375rem] leading-normal text-marketing-muted">
                <span className="text-marketing-text">For example: </span>
                <span className="font-medium text-marketing-ink">
                  {field.example}
                </span>
              </p>
            </li>
          ))}
        </ul>
        {content.fields.note ? (
          <Lead className="mt-6 max-w-[72ch] !text-base">
            {content.fields.note}
          </Lead>
        ) : null}
      </Section>

      {extra}

      <Section labelledBy="steps-heading">
        <SectionTitle id="steps-heading" className="max-w-[20ch]">
          {content.steps.title}
        </SectionTitle>
        <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-10">
          {content.steps.items.map((step) => (
            <li
              key={step.title}
              className="border-t-4 border-marketing-blue-600 pt-5"
            >
              <h3 className="font-display text-2xl font-semibold leading-tight">
                {step.title}
              </h3>
              <p className="mt-3 font-body leading-[1.6] text-marketing-muted">
                {step.body}
              </p>
            </li>
          ))}
        </ol>
      </Section>

      <Section tone="night" labelledBy="record-heading">
        <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <div>
            <SectionTitle id="record-heading">
              {content.record.title}
            </SectionTitle>
            <Lead className="mt-5 text-white/85">{content.record.lead}</Lead>
          </div>
          <figure>
            <dl className="overflow-hidden rounded-3xl bg-marketing-paper text-marketing-ink">
              {content.record.items.map((item) => (
                <div
                  key={item.key}
                  className={`grid gap-x-6 gap-y-0.5 border-b border-marketing-hair-soft px-6 py-4 font-body last:border-b-0 sm:grid-cols-[10rem_minmax(0,1fr)] ${
                    item.highlighted ? "bg-marketing-answer-soft" : ""
                  }`}
                >
                  <dt className="text-marketing-text">{item.key}</dt>
                  <dd className="font-semibold">{item.value}</dd>
                </div>
              ))}
            </dl>
            <figcaption className="mt-3 font-body text-sm text-white/75">
              Illustrative data
            </figcaption>
          </figure>
        </div>
      </Section>

      <Section labelledBy="scope-heading">
        <SectionTitle id="scope-heading">
          What it does, and what it leaves to you
        </SectionTitle>
        <div className="mt-10 grid gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <h3 className="mb-5 font-display text-2xl font-semibold">
              Available today
            </h3>
            <CheckList
              items={content.available}
              className="text-marketing-muted"
            />
          </div>
          <div>
            <h3 className="mb-5 font-display text-2xl font-semibold">
              Not included today
            </h3>
            <CheckList
              kind="no"
              items={content.notIncluded}
              className="text-marketing-muted"
            />
          </div>
        </div>
      </Section>

      <Section
        tone="answer"
        labelledBy="reading-heading"
        className="sm:py-16 lg:py-20"
      >
        {content.article ? (
          <div className="grid gap-8 lg:grid-cols-2 lg:gap-16">
            <div>
              <SectionTitle id="reading-heading">
                <Link
                  href={content.article.href}
                  className="rounded-sm underline decoration-marketing-ink/35 decoration-[3px] underline-offset-[6px] transition-colors duration-150 hover:decoration-marketing-ink"
                >
                  {content.article.title}
                </Link>
              </SectionTitle>
              <p className="mt-6 max-w-[60ch] font-body text-lg leading-[1.6]">
                {content.article.body}
              </p>
            </div>
            <blockquote className="self-center font-display text-3xl font-medium leading-[1.15] sm:text-4xl">
              “{content.article.quote}”
            </blockquote>
          </div>
        ) : (
          <SectionTitle id="reading-heading">
            Weighing up your options?
          </SectionTitle>
        )}
        <p className="mt-8 font-body">
          Comparing ConvoForm with Typeform?{" "}
          <Link
            href={typeformComparePath}
            className={`${inlineLinkClass} text-marketing-ink decoration-marketing-ink/50 hover:decoration-marketing-ink`}
          >
            Read the honest comparison
          </Link>
        </p>
      </Section>

      <FaqSection items={content.faqs} title={content.faqTitle} />

      <ClosingCta question={content.closing} registerLabel={content.ctaLabel} />
    </main>
  );
}
