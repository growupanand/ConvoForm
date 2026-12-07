import {
  CheckIcon,
  Eyebrow,
  InfoIcon,
  NotIncludedIcon,
  headingClass,
  leadClass,
  primaryCtaClass,
  sectionClass,
} from "@/app/(public)/use-cases/_components/pagePrimitives";
import { JsonLd } from "@/components/common/jsonLd";
import { typeformComparePath } from "@/lib/marketingPaths";
import { createFaqPageJsonLd } from "@/lib/structuredData";
import { cn } from "@/lib/utils";
import type { Metadata } from "next";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";

import {
  type CompareCell,
  FIRST_VERIFIED_ON_LABEL,
  type FeatureRow,
  VERIFIED_ON,
  VERIFIED_ON_LABEL,
  businessProNote,
  closing,
  convoformPlan,
  convoformSourceList,
  convoformSources,
  faqs,
  featureGroups,
  hero,
  mechanismExample,
  mechanismIntro,
  mechanismLinks,
  mechanismRows,
  pickConvoform,
  pickTypeform,
  shortAnswer,
  typeformFreePlan,
  typeformPaidPlans,
  typeformSourceGroups,
  typeformSources,
} from "./content";

const description =
  "Typeform has AI follow-ups, 3,000+ templates and 300+ integrations. Here is when Typeform is the better choice, and when ConvoForm is.";

export const metadata: Metadata = {
  title: "ConvoForm vs Typeform: An Honest Comparison",
  description,
  keywords: [
    "typeform alternative",
    "convoform vs typeform",
    "typeform comparison",
    "open source typeform alternative",
    "AI follow-up forms",
    "conversational form comparison",
  ],
  alternates: {
    canonical: typeformComparePath,
  },
  twitter: {
    card: "summary_large_image",
    title: "ConvoForm vs Typeform: An Honest Comparison",
    description,
  },
  openGraph: {
    title: "ConvoForm vs Typeform: An Honest Comparison",
    description,
  },
};

const secondaryCtaClass =
  "inline-flex items-center justify-center gap-2 rounded-full border-[1.25px] border-marketing-hair bg-marketing-surface px-6 py-[14px] font-body text-[15px] font-semibold leading-none text-marketing-ink transition duration-150 hover:-translate-y-px hover:border-marketing-blue-300 hover:text-marketing-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marketing-blue-600";

const inlineLinkClass =
  "font-semibold text-marketing-blue-600 underline decoration-marketing-blue-200 underline-offset-4 transition-colors duration-150 hover:text-marketing-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marketing-blue-600";

function SourceLink({
  id,
  label,
}: {
  id: keyof typeof typeformSources;
  label: string;
}) {
  return (
    <a
      href={typeformSources[id].url}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="ml-1 inline-flex size-5 shrink-0 translate-y-px items-center justify-center rounded-full font-mono text-[12px] leading-none text-marketing-text transition-colors duration-150 hover:bg-marketing-blue-50 hover:text-marketing-blue-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marketing-blue-600"
    >
      <span className="sr-only">Source: {label}</span>
      <span aria-hidden="true">↗</span>
    </a>
  );
}

function Verified() {
  return (
    <span className="whitespace-nowrap font-mono text-[10.5px] leading-[1.4] text-marketing-text">
      Verified <time dateTime={VERIFIED_ON}>{VERIFIED_ON_LABEL}</time>
    </span>
  );
}

function CompareCellView({
  cell,
  source,
  sourceLabel,
  compact = false,
}: {
  cell: CompareCell;
  source?: FeatureRow["source"];
  sourceLabel?: string;
  compact?: boolean;
}) {
  const icon =
    cell.status === "yes" ? (
      <CheckIcon />
    ) : cell.status === "no" ? (
      <NotIncludedIcon />
    ) : cell.status === "partial" ? (
      <InfoIcon className="mt-0.5 text-marketing-blue-600" />
    ) : null;

  return (
    <div
      className={cn(
        "flex min-w-0 items-start gap-2 font-body leading-[1.5]",
        compact ? "text-[13.5px]" : "text-[14px]",
        cell.status === "no" ? "text-marketing-text" : "text-marketing-muted",
      )}
    >
      {icon}
      <span className="min-w-0">
        {cell.label}
        {source ? (
          <SourceLink
            id={source}
            label={sourceLabel ?? typeformSources[source].label}
          />
        ) : null}
      </span>
    </div>
  );
}

function SectionIntro({
  id,
  eyebrow,
  title,
  lead,
  centered = false,
}: {
  id: string;
  eyebrow: string;
  title: ReactNode;
  lead?: ReactNode;
  centered?: boolean;
}) {
  return (
    <div className={cn(centered && "text-center")}>
      <Eyebrow centered={centered}>{eyebrow}</Eyebrow>
      <h2
        id={id}
        className={cn(headingClass, centered && "mx-auto text-center")}
      >
        {title}
      </h2>
      {lead ? (
        <p className={cn(leadClass, centered && "mx-auto text-center")}>
          {lead}
        </p>
      ) : null}
    </div>
  );
}

function Hero() {
  return (
    <section className="relative isolate min-w-0 overflow-x-clip px-4 pb-10 pt-10 min-[900px]:pb-14 min-[900px]:pt-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-marketing-dot-grid bg-[length:22px_22px] [mask-image:linear-gradient(to_bottom,#000_20%,transparent_90%)]"
      />

      <div className="mx-auto grid w-full max-w-[1160px] grid-cols-1 items-center gap-9 min-[900px]:grid-cols-[1.05fr_0.95fr] min-[900px]:gap-14">
        <div className="min-w-0">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-marketing-label"
          >
            <Link
              href="/"
              className="rounded-sm transition-colors duration-150 hover:text-marketing-ink"
            >
              Home
            </Link>
            <span aria-hidden="true">/</span>
            <span>Compare</span>
            <span aria-hidden="true">/</span>
            <span className="text-marketing-blue-600">Typeform</span>
          </nav>

          <h1 className="mt-6 max-w-[700px] font-display text-[clamp(38px,5.4vw,64px)] font-bold leading-[1.04] tracking-[-0.035em] text-marketing-ink">
            {hero.titleLead}{" "}
            <span className="text-marketing-blue-600">{hero.titleAccent}</span>
          </h1>

          <p className="mt-[18px] max-w-[590px] font-body text-[16px] leading-[1.65] text-marketing-muted min-[900px]:text-[17.5px]">
            {hero.intro}
          </p>

          <div className="mt-7 flex max-w-[360px] flex-col items-stretch gap-3 min-[900px]:max-w-none min-[900px]:flex-row">
            <Link href={closing.links.demo} className={primaryCtaClass}>
              Try the demo <span aria-hidden="true">→</span>
            </Link>
            <Link
              href={closing.links.register}
              prefetch={false}
              className={secondaryCtaClass}
            >
              Create a free form
            </Link>
          </div>

          <p className="mt-5 flex max-w-[560px] items-start gap-2.5 font-body text-sm leading-[1.6] text-marketing-text">
            <InfoIcon className="mt-0.5 text-marketing-label" />
            <span>
              {hero.disclosure}{" "}
              <a
                href="https://github.com/growupanand/ConvoForm/issues/new?title=Typeform%20comparison%20correction"
                target="_blank"
                rel="noopener noreferrer nofollow"
                className={inlineLinkClass}
              >
                Open an issue
              </a>
              .
            </span>
          </p>
        </div>

        <div className="relative isolate min-w-0 rounded-[22px] border-[1.25px] border-marketing-hair bg-marketing-surface p-5 min-[900px]:rounded-[26px] min-[900px]:p-7">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-marketing-dot-grid bg-[length:22px_22px] [mask-image:radial-gradient(ellipse_at_center,#000_25%,transparent_78%)]"
          />
          <h2 className="font-display text-[20px] font-semibold leading-[1.2] tracking-[-0.01em] text-marketing-ink">
            The short answer
          </h2>

          <div className="mt-5 border-t border-marketing-hair-soft pt-5">
            <h3 className="flex items-center gap-2 font-mono text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-marketing-label">
              <span className="size-1.5 rounded-full bg-marketing-slate" />
              {shortAnswer.typeform.title}
            </h3>
            <ul className="mt-3 grid list-none gap-2 p-0">
              {shortAnswer.typeform.items.map((item) => (
                <li
                  key={item}
                  className="font-body text-[14px] leading-[1.5] text-marketing-muted"
                >
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-5 border-t border-marketing-hair-soft pt-5">
            <h3 className="flex items-center gap-2 font-mono text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-marketing-blue-600">
              <span className="size-1.5 rounded-full bg-marketing-blue-600" />
              {shortAnswer.convoform.title}
            </h3>
            <ul className="mt-3 grid list-none gap-2 p-0">
              {shortAnswer.convoform.items.map((item) => (
                <li
                  key={item}
                  className="font-body text-[14px] font-medium leading-[1.5] text-marketing-ink"
                >
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <p className="mt-5 border-t border-dashed border-marketing-hair pt-3 font-mono text-[11px] leading-[1.5] text-marketing-text">
            No scorecard. Sources checked {VERIFIED_ON_LABEL}.
          </p>
        </div>
      </div>
    </section>
  );
}

function Mechanism() {
  return (
    <section
      id="difference"
      aria-labelledby="difference-heading"
      className={cn(sectionClass, "pt-8 min-[900px]:pt-12")}
    >
      <div className="mx-auto w-full max-w-[1160px]">
        <SectionIntro
          id="difference-heading"
          eyebrow={mechanismIntro.eyebrow}
          title={
            <>
              {mechanismIntro.titleLead}{" "}
              <span className="text-marketing-blue-600">
                {mechanismIntro.titleAccent}
              </span>
            </>
          }
          lead={mechanismIntro.body}
        />

        <div className="mt-9 grid min-[900px]:mt-10 min-[900px]:grid-cols-[1.02fr_0.98fr] min-[900px]:items-start min-[900px]:gap-6">
          <div className="overflow-hidden rounded-[22px] border-[1.25px] border-marketing-hair bg-marketing-surface">
            <div className="hidden grid-cols-[0.8fr_1fr_1fr] gap-4 border-b border-marketing-hair-soft bg-marketing-paper px-5 py-3 font-mono text-[11px] uppercase leading-none tracking-[0.08em] text-marketing-label min-[900px]:grid">
              <span />
              <span>Typeform</span>
              <span className="text-marketing-blue-600">ConvoForm</span>
            </div>

            {mechanismRows.map((row) => (
              <div
                key={row.label}
                className="border-b border-marketing-hair-soft px-5 py-4 last:border-b-0 min-[900px]:grid min-[900px]:grid-cols-[0.8fr_1fr_1fr] min-[900px]:items-start min-[900px]:gap-4"
              >
                <div className="font-mono text-[11px] font-medium uppercase leading-[1.5] tracking-[0.06em] text-marketing-label">
                  {row.label}
                </div>
                <div className="mt-3 min-[900px]:mt-0">
                  <div className="mb-1 font-mono text-[10.5px] uppercase leading-none tracking-[0.08em] text-marketing-label min-[900px]:hidden">
                    Typeform
                  </div>
                  <p className="font-body text-[14px] leading-[1.55] text-marketing-muted">
                    {row.typeform}
                    {row.source ? (
                      <SourceLink
                        id={row.source}
                        label={typeformSources[row.source].label}
                      />
                    ) : null}
                  </p>
                </div>
                <div className="mt-3 min-[900px]:mt-0">
                  <div className="mb-1 font-mono text-[10.5px] uppercase leading-none tracking-[0.08em] text-marketing-blue-600 min-[900px]:hidden">
                    ConvoForm
                  </div>
                  <p className="font-body text-[14px] leading-[1.55] text-marketing-ink">
                    {row.convoform}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <figure className="mt-5 min-[900px]:mt-0">
            <div className="rounded-[22px] border-[1.25px] border-marketing-hair bg-marketing-surface p-5 min-[900px]:p-6">
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-marketing-blue-600">
                  {mechanismExample.title}
                </span>
                <span className="rounded-full border border-dashed border-marketing-hair px-2 py-1 font-mono text-[10px] leading-none text-marketing-label">
                  Illustrative
                </span>
              </div>

              <div className="mt-4 flex flex-col gap-2">
                {mechanismExample.messages.map((message) => (
                  <div
                    key={message.text}
                    className={cn(
                      "max-w-[92%] rounded-[14px] px-3.5 py-2.5 font-body text-[13.5px] leading-[1.4]",
                      message.from === "ai" &&
                        "self-start rounded-bl-[4px] border-[1.25px] border-marketing-hair-soft bg-marketing-surface text-marketing-ink",
                      message.from === "user" &&
                        "self-end rounded-br-[4px] bg-marketing-blue-600 text-white",
                      message.from === "follow-up" &&
                        "self-start rounded-bl-[4px] border-[1.25px] border-marketing-blue-300 bg-marketing-blue-50 text-marketing-blue-700",
                    )}
                  >
                    {message.from === "follow-up" ? (
                      <span className="mb-1 block font-mono text-[10.5px] uppercase leading-none tracking-[0.08em] text-marketing-blue-600">
                        Follow-up
                      </span>
                    ) : null}
                    {message.text}
                  </div>
                ))}
              </div>

              <div className="mt-4 flex items-start gap-2 border-t border-dashed border-marketing-hair pt-3 font-body text-[13px] leading-[1.5] text-marketing-ink">
                <CheckIcon />
                <span className="min-w-0">{mechanismExample.saved}</span>
              </div>
            </div>
            <figcaption className="mt-3 font-body text-[12.5px] leading-[1.5] text-marketing-text">
              {mechanismExample.caption}
            </figcaption>
          </figure>
        </div>

        <div className="mt-6 rounded-[18px] border-[1.25px] border-marketing-hair bg-marketing-surface/60 p-4 min-[900px]:p-5">
          <p className="font-body text-[14px] leading-[1.6] text-marketing-muted">
            Typeform also has{" "}
            <strong className="font-semibold text-marketing-ink">
              FAQ with AI
            </strong>
            , a conversational question type that answers respondent questions.
            That is useful, but it is a different job: it helps the respondent
            understand the form, not the form owner collect a complete answer.
          </p>
        </div>

        <ul className="mt-4 grid list-none grid-cols-1 gap-2 p-0 min-[900px]:grid-cols-2">
          {mechanismLinks.map((link) => (
            <li key={link.label} className="min-w-0">
              {link.external ? (
                <a
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="flex items-center justify-between gap-3 rounded-[14px] border-[1.25px] border-marketing-hair bg-marketing-surface px-4 py-3 font-body text-[13.5px] font-medium leading-[1.4] text-marketing-ink transition-colors duration-150 hover:border-marketing-blue-300 hover:text-marketing-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marketing-blue-600"
                >
                  {link.label}
                  <span aria-hidden="true" className="text-marketing-blue-600">
                    ↗
                  </span>
                </a>
              ) : (
                <Link
                  href={link.href}
                  className="flex items-center justify-between gap-3 rounded-[14px] border-[1.25px] border-marketing-hair bg-marketing-surface px-4 py-3 font-body text-[13.5px] font-medium leading-[1.4] text-marketing-ink transition-colors duration-150 hover:border-marketing-blue-300 hover:text-marketing-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marketing-blue-600"
                >
                  {link.label}
                  <span aria-hidden="true" className="text-marketing-blue-600">
                    →
                  </span>
                </Link>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function FreePlanCard() {
  return (
    <div className="rounded-[22px] border-[1.25px] border-marketing-hair bg-marketing-surface p-5 min-[900px]:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="font-mono text-[11px] uppercase leading-none tracking-[0.08em] text-marketing-label">
            Typeform
          </div>
          <h3 className="mt-2 font-display text-[22px] font-semibold leading-[1.15] tracking-[-0.015em] text-marketing-ink">
            {typeformFreePlan.name}
          </h3>
        </div>
        <div className="text-right">
          <div className="font-display text-[28px] font-bold leading-none tracking-[-0.02em] text-marketing-ink">
            {typeformFreePlan.monthly}
          </div>
          <div className="mt-1 font-mono text-[10.5px] leading-none text-marketing-text">
            forever
          </div>
        </div>
      </div>

      <p className="mt-4 font-body text-[14px] leading-[1.6] text-marketing-muted">
        <strong className="font-semibold text-marketing-ink">
          {typeformFreePlan.responses}
        </strong>{" "}
        across all forms. {typeformFreePlan.notes}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-marketing-hair-soft pt-3">
        <Verified />
        <a
          href={typeformSources[typeformFreePlan.source].url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="font-mono text-[10.5px] text-marketing-blue-600 underline decoration-marketing-blue-200 underline-offset-4 hover:text-marketing-blue-700"
        >
          Source <span aria-hidden="true">↗</span>
        </a>
      </div>
    </div>
  );
}

function ConvoformPlanCard() {
  return (
    <div className="rounded-[22px] border-[1.25px] border-marketing-blue-200 bg-marketing-surface p-5 min-[900px]:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="font-mono text-[11px] uppercase leading-none tracking-[0.08em] text-marketing-blue-600">
            ConvoForm
          </div>
          <h3 className="mt-2 font-display text-[22px] font-semibold leading-[1.15] tracking-[-0.015em] text-marketing-ink">
            {convoformPlan.name}
          </h3>
        </div>
        <div className="text-right">
          <div className="font-display text-[28px] font-bold leading-none tracking-[-0.02em] text-marketing-blue-600">
            {convoformPlan.price}
          </div>
          <div className="mt-1 font-mono text-[10.5px] leading-none text-marketing-text">
            while in beta
          </div>
        </div>
      </div>

      <ul className="mt-4 grid list-none gap-2 p-0 font-body text-[14px] leading-[1.5] text-marketing-muted">
        <li className="flex items-start gap-2">
          <CheckIcon />
          <span>
            <strong className="font-semibold text-marketing-ink">
              {convoformPlan.responses}
            </strong>{" "}
            per organization
          </span>
        </li>
        <li className="flex items-start gap-2">
          <CheckIcon />
          <span>{convoformPlan.forms}</span>
        </li>
        <li className="flex items-start gap-2">
          <CheckIcon />
          <span>{convoformPlan.storage} of file storage</span>
        </li>
        <li className="flex items-start gap-2">
          <CheckIcon />
          <span>{convoformPlan.ai}</span>
        </li>
      </ul>

      <p className="mt-4 font-body text-[12.5px] leading-[1.55] text-marketing-text">
        {convoformPlan.files}. {convoformPlan.note}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-marketing-hair-soft pt-3">
        <Verified />
        <a
          href={convoformSources.pricing.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="font-mono text-[10.5px] text-marketing-blue-600 underline decoration-marketing-blue-200 underline-offset-4 hover:text-marketing-blue-700"
        >
          Source <span aria-hidden="true">↗</span>
        </a>
      </div>
    </div>
  );
}

function Pricing() {
  return (
    <section
      id="pricing"
      aria-labelledby="pricing-heading"
      className={cn(sectionClass, "pt-8 min-[900px]:pt-12")}
    >
      <div className="mx-auto w-full max-w-[1160px]">
        <SectionIntro
          id="pricing-heading"
          eyebrow="Pricing and limits"
          title={
            <>
              What you pay,{" "}
              <span className="text-marketing-blue-600">and what you get</span>
            </>
          }
          lead="Typeform's prices are public list prices in USD. Yearly shows the effective monthly price when billed annually. ConvoForm has one free beta plan and no paid tier."
        />

        <div className="mt-9 grid grid-cols-1 gap-3.5 min-[900px]:grid-cols-2 min-[900px]:gap-5">
          <FreePlanCard />
          <ConvoformPlanCard />
        </div>

        <div className="mt-5 overflow-hidden rounded-[22px] border-[1.25px] border-marketing-hair bg-marketing-surface">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-marketing-hair-soft bg-marketing-paper px-5 py-4">
            <div>
              <div className="font-mono text-[11px] uppercase leading-none tracking-[0.08em] text-marketing-label">
                Typeform paid plans
              </div>
              <p className="mt-2 font-body text-[13.5px] leading-[1.5] text-marketing-muted">
                Monthly list price. Yearly is the effective monthly rate when
                billed annually.
              </p>
            </div>
            <Verified />
          </div>

          <div className="hidden min-[1100px]:block">
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">
                Typeform paid plans, prices, response limits and notes, verified
                8 December 2026
              </caption>
              <thead>
                <tr className="border-b border-marketing-hair-soft">
                  <th
                    scope="col"
                    className="px-5 py-3 font-mono text-[10.5px] font-medium uppercase leading-none tracking-[0.08em] text-marketing-label"
                  >
                    Plan
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 font-mono text-[10.5px] font-medium uppercase leading-none tracking-[0.08em] text-marketing-label"
                  >
                    Price
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 font-mono text-[10.5px] font-medium uppercase leading-none tracking-[0.08em] text-marketing-label"
                  >
                    Responses
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 font-mono text-[10.5px] font-medium uppercase leading-none tracking-[0.08em] text-marketing-label"
                  >
                    Notes
                  </th>
                  <th
                    scope="col"
                    className="px-5 py-3 text-right font-mono text-[10.5px] font-medium uppercase leading-none tracking-[0.08em] text-marketing-label"
                  >
                    Verified
                  </th>
                </tr>
              </thead>
              <tbody>
                {typeformPaidPlans.map((plan) => (
                  <tr
                    key={plan.name}
                    className="border-b border-marketing-hair-soft last:border-b-0"
                  >
                    <th
                      scope="row"
                      className="whitespace-nowrap px-5 py-4 align-top font-display text-[15px] font-semibold leading-[1.3] text-marketing-ink"
                    >
                      {plan.name}
                    </th>
                    <td className="whitespace-nowrap px-4 py-4 align-top">
                      <span className="font-body text-[14px] font-medium text-marketing-ink">
                        {plan.monthly}
                        {plan.monthly === "Custom" ? null : (
                          <span className="font-normal text-marketing-text">
                            /mo
                          </span>
                        )}
                      </span>
                      <span className="mt-1 block font-mono text-[10.5px] leading-[1.4] text-marketing-text">
                        {plan.yearly === "Custom"
                          ? "Custom"
                          : `${plan.yearly}/mo yearly`}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 align-top font-body text-[14px] text-marketing-muted">
                      {plan.responses}
                    </td>
                    <td className="px-4 py-4 align-top font-body text-[13.5px] leading-[1.5] text-marketing-muted">
                      {plan.notes}
                    </td>
                    <td className="px-5 py-4 text-right align-top">
                      <Verified />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="grid list-none gap-0 p-0 min-[1100px]:hidden">
            {typeformPaidPlans.map((plan) => (
              <li
                key={plan.name}
                className="border-b border-marketing-hair-soft px-5 py-4 last:border-b-0"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="font-display text-[16px] font-semibold leading-[1.2] text-marketing-ink">
                    {plan.name}
                  </h3>
                  <span className="whitespace-nowrap font-body text-[14px] font-medium text-marketing-ink">
                    {plan.monthly}
                    {plan.monthly === "Custom" ? null : (
                      <span className="font-normal text-marketing-text">
                        /mo
                      </span>
                    )}
                  </span>
                </div>
                <div className="mt-1 font-mono text-[10.5px] leading-[1.4] text-marketing-text">
                  {plan.yearly === "Custom"
                    ? "Custom"
                    : `${plan.yearly}/mo yearly`}{" "}
                  · {plan.responses}
                </div>
                <p className="mt-2 font-body text-[13.5px] leading-[1.55] text-marketing-muted">
                  {plan.notes}
                </p>
                <div className="mt-2">
                  <Verified />
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="mt-3 flex max-w-[860px] items-start gap-2 font-body text-[12.5px] leading-[1.6] text-marketing-text">
          <InfoIcon className="mt-0.5 shrink-0 text-marketing-label" />
          <span>
            {businessProNote}{" "}
            <a
              href={typeformSources.businessPro.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className={inlineLinkClass}
            >
              Business Pro source
            </a>
            .
          </span>
        </p>
      </div>
    </section>
  );
}

function PickCard({
  kind,
  title,
  items,
}: {
  kind: "typeform" | "convoform";
  title: string;
  items: ReadonlyArray<{ title: string; body: string }>;
}) {
  const isConvoform = kind === "convoform";

  return (
    <div
      className={cn(
        "rounded-[22px] border-[1.25px] p-5 min-[900px]:p-7",
        isConvoform
          ? "border-marketing-blue-200 bg-marketing-surface"
          : "border-marketing-hair bg-marketing-surface/60",
      )}
    >
      <h3 className="font-display text-[clamp(24px,2.6vw,32px)] font-semibold leading-[1.12] tracking-[-0.02em] text-marketing-ink">
        {title}
      </h3>

      <ul className="mt-6 grid list-none gap-5 p-0">
        {items.map((item) => (
          <li key={item.title} className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className={cn(
                "mt-[7px] size-1.5 shrink-0 rounded-full",
                isConvoform ? "bg-marketing-blue-600" : "bg-marketing-slate",
              )}
            />
            <div className="min-w-0">
              <h4 className="font-display text-[16px] font-semibold leading-[1.3] text-marketing-ink">
                {item.title}
              </h4>
              <p className="mt-1.5 font-body text-[14px] leading-[1.6] text-marketing-muted">
                {item.body}
              </p>
            </div>
          </li>
        ))}
      </ul>

      {isConvoform ? (
        <p className="mt-6 border-t border-dashed border-marketing-hair pt-4 font-body text-[13px] leading-[1.6] text-marketing-text">
          If you need templates, payments, multi-language or SSO today, Typeform
          is the better choice.
        </p>
      ) : null}
    </div>
  );
}

function PickSections() {
  return (
    <section
      id="fit"
      aria-labelledby="fit-heading"
      className={cn(sectionClass, "pt-8 min-[900px]:pt-12")}
    >
      <div className="mx-auto w-full max-w-[1160px]">
        <SectionIntro
          id="fit-heading"
          eyebrow="The fit"
          title={
            <>
              There is no universal winner.{" "}
              <span className="text-marketing-blue-600">
                Pick the one that fits.
              </span>
            </>
          }
          lead="A comparison is only useful if it can tell you when the other product is better. This part does."
        />

        <div className="mt-9 grid grid-cols-1 gap-4 min-[900px]:grid-cols-2 min-[900px]:gap-5">
          <PickCard
            kind="typeform"
            title="Pick Typeform if..."
            items={pickTypeform}
          />
          <PickCard
            kind="convoform"
            title="Pick ConvoForm if..."
            items={pickConvoform}
          />
        </div>
      </div>
    </section>
  );
}

function FeatureTable() {
  return (
    <section
      id="comparison"
      aria-labelledby="comparison-heading"
      className={cn(sectionClass, "pt-8 min-[900px]:pt-12")}
    >
      <div className="mx-auto w-full max-w-[1160px]">
        <SectionIntro
          id="comparison-heading"
          eyebrow="The full comparison"
          title={
            <>
              Every row,{" "}
              <span className="text-marketing-blue-600">with its source</span>
            </>
          }
          lead="A check means the feature is included. A dash means it is not. An info mark means the feature exists with a qualification; the label says what it is. ConvoForm values are included in the free beta unless the label says otherwise. Every Typeform price and feature claim links to its source and carries its verification date."
        />

        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[10.5px] leading-none text-marketing-text">
          <span className="flex items-center gap-1.5">
            <CheckIcon /> Included
          </span>
          <span className="flex items-center gap-1.5">
            <NotIncludedIcon /> Not included
          </span>
          <span className="flex items-center gap-1.5">
            <InfoIcon className="text-marketing-blue-600" /> Qualified
          </span>
        </div>

        <div className="mt-5 hidden overflow-hidden rounded-[22px] border-[1.25px] border-marketing-hair bg-marketing-surface min-[1100px]:block">
          <table className="w-full border-collapse text-left">
            <caption className="sr-only">
              ConvoForm and Typeform feature comparison, verified 8 December
              2026
            </caption>
            <thead>
              <tr className="border-b border-marketing-hair-soft bg-marketing-paper">
                <th
                  scope="col"
                  className="w-[34%] px-5 py-3 font-mono text-[10.5px] font-medium uppercase leading-none tracking-[0.08em] text-marketing-label"
                >
                  Feature
                </th>
                <th
                  scope="col"
                  className="w-[23%] px-4 py-3 font-mono text-[10.5px] font-medium uppercase leading-none tracking-[0.08em] text-marketing-blue-600"
                >
                  ConvoForm
                </th>
                <th
                  scope="col"
                  className="w-[25%] px-4 py-3 font-mono text-[10.5px] font-medium uppercase leading-none tracking-[0.08em] text-marketing-label"
                >
                  Typeform
                </th>
                <th
                  scope="col"
                  className="px-5 py-3 text-right font-mono text-[10.5px] font-medium uppercase leading-none tracking-[0.08em] text-marketing-label"
                >
                  Verified
                </th>
              </tr>
            </thead>
            <tbody>
              {featureGroups.map((group) => (
                <Fragment key={group.title}>
                  <tr>
                    <th
                      colSpan={4}
                      scope="colgroup"
                      className="border-b border-marketing-hair-soft bg-marketing-paper/60 px-5 py-2.5 text-left font-mono text-[10.5px] font-medium uppercase leading-none tracking-[0.08em] text-marketing-label"
                    >
                      {group.title}
                    </th>
                  </tr>
                  {group.rows.map((row) => (
                    <tr
                      key={row.feature}
                      className="border-b border-marketing-hair-soft last:border-b-0"
                    >
                      <th
                        scope="row"
                        className="px-5 py-3.5 align-top font-body text-[13.5px] font-medium leading-[1.5] text-marketing-ink"
                      >
                        {row.feature}
                      </th>
                      <td className="px-4 py-3.5 align-top">
                        <CompareCellView cell={row.convoform} compact />
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <CompareCellView
                          cell={row.typeform}
                          source={row.source}
                          sourceLabel={row.feature}
                          compact
                        />
                      </td>
                      <td className="px-5 py-3.5 text-right align-top">
                        <Verified />
                      </td>
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 min-[1100px]:hidden">
          {featureGroups.map((group) => (
            <div key={group.title} className="mt-5 first:mt-0">
              <h3 className="mb-2 font-mono text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-marketing-label">
                {group.title}
              </h3>
              <ul className="grid list-none gap-2 p-0">
                {group.rows.map((row) => (
                  <li
                    key={row.feature}
                    className="rounded-[16px] border-[1.25px] border-marketing-hair bg-marketing-surface p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h4 className="font-body text-[14px] font-medium leading-[1.45] text-marketing-ink">
                        {row.feature}
                      </h4>
                      <Verified />
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-3 min-[600px]:grid-cols-2">
                      <div>
                        <div className="mb-1 font-mono text-[10px] uppercase leading-none tracking-[0.08em] text-marketing-blue-600">
                          ConvoForm
                        </div>
                        <CompareCellView cell={row.convoform} compact />
                      </div>
                      <div>
                        <div className="mb-1 font-mono text-[10px] uppercase leading-none tracking-[0.08em] text-marketing-label">
                          Typeform
                        </div>
                        <CompareCellView
                          cell={row.typeform}
                          source={row.source}
                          sourceLabel={row.feature}
                          compact
                        />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className={cn(sectionClass, "pt-8 min-[900px]:pt-12")}
    >
      <div className="mx-auto w-full max-w-[1160px]">
        <SectionIntro
          id="faq-heading"
          eyebrow="Questions"
          title={
            <>
              The questions people ask{" "}
              <span className="text-marketing-blue-600">before choosing</span>
            </>
          }
          centered
        />

        <div className="mx-auto mt-9 max-w-[820px] border-t-[1.25px] border-marketing-hair">
          {faqs.map((faq, index) => (
            <details
              key={faq.question}
              open={index === 0}
              className="group border-b-[1.25px] border-marketing-hair"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-[18px] font-display text-[16.5px] font-semibold leading-[1.3] text-marketing-ink transition-colors duration-200 hover:text-marketing-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marketing-blue-600 min-[900px]:py-[22px] min-[900px]:text-[18px] group-open:text-marketing-blue-700 [&::-webkit-details-marker]:hidden">
                <span className="flex items-baseline">
                  <span
                    aria-hidden="true"
                    className="mr-3.5 shrink-0 font-mono text-[11px] font-medium leading-none tracking-[0.06em] text-marketing-label"
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  {faq.question}
                </span>
                <span
                  aria-hidden="true"
                  className="relative size-7 shrink-0 rounded-full border-[1.25px] border-marketing-hair transition-[transform,border-color] [transition-duration:250ms] [transition-timing-function:cubic-bezier(0.65,0,0.35,1)] group-open:rotate-45 group-open:border-marketing-blue-300 motion-reduce:transition-none"
                >
                  <span className="absolute left-1/2 top-1/2 h-0 w-[11px] -translate-x-1/2 -translate-y-1/2 border-t-[1.25px] border-marketing-ink" />
                  <span className="absolute left-1/2 top-1/2 h-0 w-[11px] -translate-x-1/2 -translate-y-1/2 rotate-90 border-t-[1.25px] border-marketing-ink" />
                </span>
              </summary>
              <div className="max-w-[620px] pb-5 font-body text-[15px] leading-[1.65] text-marketing-muted min-[900px]:pb-6 min-[900px]:pr-11 min-[900px]:text-[15.5px]">
                {faq.answer}
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section
      id="get-started"
      aria-labelledby="close-heading"
      className="min-w-0 px-4 pb-[72px] pt-10"
    >
      <div className="mx-auto min-w-0 max-w-[1160px]">
        <div className="relative isolate overflow-hidden rounded-[26px] border-[1.25px] border-marketing-hair bg-marketing-surface px-[22px] pb-[26px] pt-9 min-[900px]:rounded-[32px] min-[900px]:px-16 min-[900px]:py-14">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 bg-marketing-dot-grid bg-[length:22px_22px] [mask-image:radial-gradient(ellipse_90%_60%_at_50%_80%,#000_25%,transparent_80%)] min-[900px]:[mask-image:radial-gradient(ellipse_70%_90%_at_72%_50%,#000_25%,transparent_80%)]"
          />

          <div className="max-w-[680px]">
            <Eyebrow>Get started</Eyebrow>
            <h2
              id="close-heading"
              className="max-w-[620px] font-display text-[clamp(34px,4.6vw,56px)] font-bold leading-[1.04] tracking-[-0.03em] text-marketing-ink"
            >
              {closing.titleLead}{" "}
              <span className="text-marketing-blue-600">
                {closing.titleAccent}
              </span>
            </h2>
            <p className="mt-4 max-w-[560px] font-body text-[15.5px] leading-[1.6] text-marketing-muted min-[900px]:text-[17px]">
              {closing.body}
            </p>

            <div className="mt-7 flex max-w-[340px] flex-col items-stretch gap-3 min-[900px]:max-w-none min-[900px]:flex-row">
              <Link href={closing.links.demo} className={primaryCtaClass}>
                Open the demo <span aria-hidden="true">→</span>
              </Link>
              <Link
                href={closing.links.register}
                prefetch={false}
                className={secondaryCtaClass}
              >
                Create a free form
              </Link>
            </div>

            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 font-body text-sm leading-[1.5] text-marketing-text">
              <Link
                href={closing.links.studyAbroad}
                className={inlineLinkClass}
              >
                Study-abroad use case
              </Link>
              <Link
                href={closing.links.jobApplication}
                className={inlineLinkClass}
              >
                Job-application use case
              </Link>
              <Link href={closing.links.articles} className={inlineLinkClass}>
                Read the articles
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Sources() {
  return (
    <section
      id="sources"
      aria-labelledby="sources-heading"
      className="min-w-0 border-t-[1.25px] border-marketing-hair px-4 pb-14 pt-10"
    >
      <div className="mx-auto w-full max-w-[1160px]">
        <div className="grid grid-cols-1 gap-8 min-[900px]:grid-cols-[0.85fr_1.15fr] min-[900px]:gap-14">
          <div>
            <Eyebrow>Verification</Eyebrow>
            <h2
              id="sources-heading"
              className="max-w-[460px] font-display text-[clamp(28px,3.4vw,40px)] font-bold leading-[1.08] tracking-[-0.025em] text-marketing-ink"
            >
              Every claim has a date and{" "}
              <span className="text-marketing-blue-600">a source</span>
            </h2>
            <p className="mt-4 max-w-[480px] font-body text-[14.5px] leading-[1.65] text-marketing-muted">
              Typeform claims were first checked on {FIRST_VERIFIED_ON_LABEL}{" "}
              and re-checked on{" "}
              <time dateTime={VERIFIED_ON}>{VERIFIED_ON_LABEL}</time>. ConvoForm
              claims were checked against the public repository on the same day.
              Prices and plans change; follow the links before relying on them.
            </p>
            <p className="mt-4 max-w-[480px] font-body text-[13px] leading-[1.6] text-marketing-text">
              Spotted a stale claim?{" "}
              <a
                href="https://github.com/growupanand/ConvoForm/issues/new?title=Stale%20Typeform%20comparison%20claim"
                target="_blank"
                rel="noopener noreferrer nofollow"
                className={inlineLinkClass}
              >
                Open an issue
              </a>{" "}
              and we will fix it.
            </p>
            <p className="mt-6 max-w-[480px] border-t border-dashed border-marketing-hair pt-4 font-mono text-[10.5px] leading-[1.6] text-marketing-text">
              Typeform is a trademark of its respective owner. ConvoForm is not
              affiliated with or endorsed by Typeform. Prices are shown in USD.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 min-[600px]:grid-cols-2">
            {typeformSourceGroups.map((group) => (
              <div key={group.title}>
                <h3 className="font-mono text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-marketing-label">
                  {group.title}
                </h3>
                <ul className="mt-3 grid list-none gap-2 p-0">
                  {group.ids.map((id) => (
                    <li key={id}>
                      <a
                        href={typeformSources[id].url}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="font-body text-[13.5px] leading-[1.5] text-marketing-blue-600 underline decoration-marketing-blue-200 underline-offset-4 transition-colors duration-150 hover:text-marketing-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marketing-blue-600"
                      >
                        {typeformSources[id].label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            <div>
              <h3 className="font-mono text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-marketing-label">
                ConvoForm
              </h3>
              <ul className="mt-3 grid list-none gap-2 p-0">
                {convoformSourceList.map((source) => (
                  <li key={source.label}>
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="font-body text-[13.5px] leading-[1.5] text-marketing-blue-600 underline decoration-marketing-blue-200 underline-offset-4 transition-colors duration-150 hover:text-marketing-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marketing-blue-600"
                    >
                      {source.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function TypeformComparePage() {
  return (
    <main className="min-w-0">
      <JsonLd data={createFaqPageJsonLd(faqs)} />
      <Hero />
      <Mechanism />
      <Pricing />
      <PickSections />
      <FeatureTable />
      <Faq />
      <FinalCta />
      <Sources />
    </main>
  );
}
