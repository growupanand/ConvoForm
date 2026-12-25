import { JsonLd } from "@/components/common/jsonLd";
import { ClosingCta } from "@/components/marketing/closingCta";
import { FaqSection } from "@/components/marketing/faqSection";
import { PageHero } from "@/components/marketing/pageHero";
import {
  ArrowLink,
  ButtonLink,
  Exchange,
  ExternalLink,
  Lead,
  RegisterButton,
  Section,
  SectionTitle,
} from "@/components/marketing/ui";
import { createPageMetadata } from "@/lib/marketingMetadata";
import {
  articlesPath,
  demoPath,
  jobApplicationArticlePath,
  jobApplicationUseCasePath,
  repositoryUrl,
  studyAbroadArticlePath,
  studyAbroadUseCasePath,
  typeformComparePath,
} from "@/lib/marketingPaths";
import { createFaqPageJsonLd } from "@/lib/structuredData";
import { cn } from "@/lib/utils";
import { Check, CircleDashed, Minus } from "lucide-react";
import { Fragment } from "react";

import {
  type CompareCell,
  FIRST_VERIFIED_ON_LABEL,
  type TypeformSourceId,
  VERIFIED_ON,
  VERIFIED_ON_LABEL,
  businessProNote,
  convoformPlan,
  convoformSourceList,
  convoformSources,
  faqs,
  featureGroups,
  hero,
  mechanismExample,
  mechanismIntro,
  mechanismRows,
  pickConvoform,
  pickTypeform,
  shortAnswer,
  typeformFreePlan,
  typeformPaidPlans,
  typeformSourceGroups,
  typeformSources,
} from "./content";

export const metadata = {
  ...createPageMetadata({
    title: "ConvoForm vs Typeform: An Honest Comparison",
    description:
      "Typeform has AI follow-ups, 3,000+ templates and 300+ integrations. Here is when Typeform is the better choice, and when ConvoForm is.",
    path: typeformComparePath,
  }),
  keywords: [
    "typeform alternative",
    "convoform vs typeform",
    "typeform comparison",
    "open source typeform alternative",
    "AI follow-up forms",
  ],
};

function SourceLink({ id, about }: { id: TypeformSourceId; about: string }) {
  return (
    <a
      href={typeformSources[id].url}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="ml-1.5 inline-block rounded-sm font-body text-sm text-marketing-blue-700 underline decoration-marketing-blue-200 underline-offset-4 hover:decoration-marketing-blue-600"
    >
      source<span className="sr-only"> for {about}</span>
    </a>
  );
}

const statusIcon = {
  yes: { Icon: Check, label: "Included", className: "text-marketing-blue-600" },
  no: { Icon: Minus, label: "Not included", className: "text-marketing-text" },
  partial: {
    Icon: CircleDashed,
    label: "Partly",
    className: "text-marketing-ink",
  },
} as const;

function Cell({ cell }: { cell: CompareCell }) {
  const status = cell.status === "text" ? null : statusIcon[cell.status];

  return (
    <span className="inline-flex gap-2">
      {status ? (
        <status.Icon
          aria-hidden="true"
          strokeWidth={2.5}
          className={cn("mt-1 size-4 shrink-0", status.className)}
        />
      ) : null}
      <span>
        {status ? <span className="sr-only">{status.label}: </span> : null}
        {cell.label}
      </span>
    </span>
  );
}

function Verified() {
  return <time dateTime={VERIFIED_ON}>{VERIFIED_ON_LABEL}</time>;
}

const stackedCell =
  "block pt-2 align-top md:table-cell md:px-5 md:py-4 md:first:pl-0";
const cellName =
  "mb-0.5 block text-sm font-normal text-marketing-text md:hidden";

export default function TypeformComparePage() {
  return (
    <main className="min-w-0">
      <JsonLd data={createFaqPageJsonLd(faqs)} />

      <PageHero
        tone="sky"
        title={hero.title}
        lead={hero.intro}
        actions={
          <>
            <ButtonLink href={demoPath}>Try the demo</ButtonLink>
            <RegisterButton variant="outline" />
          </>
        }
        visual={
          <div className="grid gap-4">
            {[shortAnswer.typeform, shortAnswer.convoform].map(
              (side, index) => (
                <div
                  key={side.title}
                  className={cn(
                    "w-[92%] rounded-[1.75rem] p-6 sm:p-8",
                    index === 0
                      ? "rounded-bl-lg bg-marketing-paper"
                      : "ml-auto rounded-br-lg bg-marketing-answer",
                  )}
                >
                  <h2 className="font-display text-2xl font-semibold leading-tight">
                    {side.title}
                  </h2>
                  <ul className="mt-3 list-disc space-y-1.5 pl-5 font-body leading-normal">
                    {side.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ),
            )}
          </div>
        }
      />

      <Section labelledBy="difference-heading" id="difference">
        <div className="grid gap-6 lg:grid-cols-2 lg:items-end lg:gap-16">
          <SectionTitle id="difference-heading">
            {mechanismIntro.title}
          </SectionTitle>
          <Lead>{mechanismIntro.body}</Lead>
        </div>
        <div className="mt-12 grid items-start gap-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
          <dl className="border-t border-marketing-hair font-body">
            {mechanismRows.map((row) => (
              <div
                key={row.label}
                className="border-b border-marketing-hair py-6"
              >
                <dt className="font-display text-2xl font-semibold leading-tight">
                  {row.label}
                </dt>
                <dd className="mt-3 grid gap-4 leading-[1.55] text-marketing-muted sm:grid-cols-2 sm:gap-8">
                  <span>
                    <span className="block text-sm text-marketing-text">
                      Typeform
                    </span>
                    {row.typeform}
                    {row.source ? (
                      <SourceLink id={row.source} about={row.label} />
                    ) : null}
                  </span>
                  <span className="text-marketing-ink">
                    <span className="block text-sm text-marketing-text">
                      ConvoForm
                    </span>
                    {row.convoform}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
          <div className="rounded-3xl bg-marketing-sky p-4 sm:p-6 lg:sticky lg:top-24">
            <Exchange
              messages={mechanismExample.messages}
              field={mechanismExample.field}
              saved={mechanismExample.saved}
            />
            <p className="px-2 pt-4 font-body text-[0.9375rem] leading-normal text-marketing-muted">
              The field asks for a budget with a currency and a scope, so the
              follow-up asks for both.
            </p>
          </div>
        </div>
        <Lead className="mt-10">
          Typeform also has FAQ with AI, a question type that answers
          respondents&apos; questions. That&apos;s useful, and it&apos;s a
          different job from collecting a complete answer.
        </Lead>
        <ul className="mt-6 flex flex-wrap gap-x-8 gap-y-3 font-body">
          <li>
            <ExternalLink href={typeformSources.clarify.url}>
              Typeform&apos;s Clarify with AI source
            </ExternalLink>
          </li>
          <li>
            <ExternalLink href={typeformSources.faqWithAi.url}>
              Typeform&apos;s FAQ with AI source
            </ExternalLink>
          </li>
          <li>
            <ArrowLink href={studyAbroadArticlePath} className="min-h-0">
              Follow-ups compared with branching
            </ArrowLink>
          </li>
          <li>
            <ArrowLink href={jobApplicationArticlePath} className="min-h-0">
              The same question in hiring
            </ArrowLink>
          </li>
        </ul>
      </Section>

      <Section tone="sky" labelledBy="pricing-heading" id="pricing">
        <div className="grid gap-6 lg:grid-cols-2 lg:items-end lg:gap-16">
          <SectionTitle id="pricing-heading">
            What you pay, and what you get
          </SectionTitle>
          <Lead>
            Typeform prices are public list prices in USD, checked <Verified />.
            ConvoForm has one free beta plan and no paid tier.
          </Lead>
        </div>
        <div className="mt-10 grid gap-4 lg:grid-cols-2">
          <div className="rounded-3xl bg-marketing-paper p-6 sm:p-8">
            <h3 className="font-display text-2xl font-semibold">
              Typeform {typeformFreePlan.name}
            </h3>
            <p className="mt-3 font-display text-4xl font-bold leading-none">
              {typeformFreePlan.responses}
            </p>
            <p className="mt-4 font-body leading-[1.6] text-marketing-muted">
              Across all forms. {typeformFreePlan.notes}
              <SourceLink id={typeformFreePlan.source} about="Typeform Free" />
            </p>
          </div>
          <div className="rounded-3xl bg-marketing-answer p-6 sm:p-8">
            <h3 className="font-display text-2xl font-semibold">
              {convoformPlan.name}
            </h3>
            <p className="mt-3 font-display text-4xl font-bold leading-none">
              {convoformPlan.responses}
            </p>
            <p className="mt-4 font-body leading-[1.6]">
              Per organization. {convoformPlan.forms}, {convoformPlan.storage}{" "}
              of file storage and {convoformPlan.ai}. {convoformPlan.files}.{" "}
              {convoformPlan.note}{" "}
              <ExternalLink
                href={convoformSources.pricing.url}
                className="text-marketing-ink decoration-marketing-ink/50 hover:decoration-marketing-ink"
              >
                source
              </ExternalLink>
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-3xl bg-marketing-paper p-6 sm:p-8">
          <h3 className="font-display text-2xl font-semibold">
            Typeform&apos;s paid plans
          </h3>
          <table className="mt-4 block w-full border-collapse text-left font-body md:table">
            <caption className="sr-only">
              Typeform paid plans with monthly price, yearly price per month,
              response limit and notes
            </caption>
            <thead className="hidden md:table-header-group">
              <tr className="border-b border-marketing-hair text-sm text-marketing-text">
                {["Plan", "Monthly", "Billed yearly", "Responses", "Notes"].map(
                  (column) => (
                    <th
                      key={column}
                      scope="col"
                      className="px-5 py-3 font-medium first:pl-0"
                    >
                      {column}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="block tabular-nums md:table-row-group">
              {typeformPaidPlans.map((plan) => (
                <tr
                  key={plan.name}
                  className="block border-b border-marketing-hair-soft py-4 last:border-b-0 md:table-row md:py-0"
                >
                  <th
                    scope="row"
                    className={cn(
                      stackedCell,
                      "font-display text-xl font-semibold",
                    )}
                  >
                    {plan.name}
                  </th>
                  <td className={cn(stackedCell, "font-semibold")}>
                    {plan.monthly}
                    {plan.monthly === "Custom" ? "" : "/month"}
                  </td>
                  <td className={stackedCell}>
                    {plan.yearly === "Custom"
                      ? "Custom"
                      : `${plan.yearly}/month`}
                    <span className="text-marketing-text md:hidden">
                      {plan.yearly === "Custom" ? "" : " billed yearly"}
                    </span>
                  </td>
                  <td className={stackedCell}>
                    {plan.responses}
                    <span className="text-marketing-text md:hidden">
                      {" "}
                      responses
                    </span>
                  </td>
                  <td className={cn(stackedCell, "text-marketing-muted")}>
                    {plan.notes}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-5 max-w-[80ch] font-body text-[0.9375rem] leading-[1.6] text-marketing-muted">
            <ExternalLink href={typeformSources.pricing.url}>
              Typeform pricing
            </ExternalLink>
            , checked <Verified />. {businessProNote}
          </p>
        </div>
      </Section>

      <Section labelledBy="fit-heading" id="fit">
        <SectionTitle id="fit-heading" className="max-w-[18ch]">
          Neither one wins for everybody
        </SectionTitle>
        <div className="mt-10 grid gap-14 lg:grid-cols-2 lg:gap-16">
          {[
            { title: "Pick Typeform if", items: pickTypeform },
            { title: "Pick ConvoForm if", items: pickConvoform },
          ].map((side) => (
            <div key={side.title}>
              <h3 className="font-display text-3xl font-bold">{side.title}</h3>
              <dl className="mt-5 border-t border-marketing-hair">
                {side.items.map((item) => (
                  <div
                    key={item.title}
                    className="border-b border-marketing-hair py-5 font-body"
                  >
                    <dt className="text-lg font-semibold leading-snug">
                      {item.title}
                    </dt>
                    <dd className="mt-1.5 leading-[1.6] text-marketing-muted">
                      {item.body}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      </Section>

      <Section
        labelledBy="comparison-heading"
        id="comparison"
        className="pt-0 sm:pt-0 lg:pt-0"
      >
        <SectionTitle id="comparison-heading">Feature by feature</SectionTitle>
        <Lead className="mt-5">
          A check means it&apos;s included, a dash means it isn&apos;t, and a
          dotted circle means partly. ConvoForm&apos;s features are free in the
          beta.
        </Lead>
        <table className="mt-10 block w-full border-collapse text-left font-body md:table">
          <caption className="sr-only">
            ConvoForm and Typeform features, checked {VERIFIED_ON_LABEL}
          </caption>
          <thead className="sticky top-16 z-10 hidden bg-marketing-paper md:table-header-group">
            <tr className="border-b-2 border-marketing-ink">
              {["Feature", "ConvoForm", "Typeform"].map((column) => (
                <th
                  key={column}
                  scope="col"
                  className="px-5 py-3 font-display text-xl font-semibold first:pl-0"
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="block md:table-row-group">
            {featureGroups.map((group) => (
              <Fragment key={group.title}>
                <tr className="block md:table-row">
                  <th
                    colSpan={3}
                    scope="colgroup"
                    className="block pb-2 pt-10 font-display text-2xl font-semibold md:table-cell"
                  >
                    {group.title}
                  </th>
                </tr>
                {group.rows.map((row) => (
                  <tr
                    key={row.feature}
                    className="block border-b border-marketing-hair py-4 md:table-row md:py-0"
                  >
                    <th
                      scope="row"
                      className={cn(stackedCell, "font-medium md:w-2/5")}
                    >
                      {row.feature}
                    </th>
                    <td className={stackedCell}>
                      <span className={cellName}>ConvoForm</span>
                      <Cell cell={row.convoform} />
                    </td>
                    <td className={cn(stackedCell, "text-marketing-muted")}>
                      <span className={cellName}>Typeform</span>
                      <Cell cell={row.typeform} />
                      {row.source ? (
                        <SourceLink id={row.source} about={row.feature} />
                      ) : null}
                    </td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </Section>

      <Section tone="sky" labelledBy="sources-heading" id="sources">
        <div className="grid gap-6 lg:grid-cols-2 lg:gap-16">
          <SectionTitle id="sources-heading">
            Every claim has a date and a source
          </SectionTitle>
          <div>
            <Lead>{hero.disclosure}</Lead>
            <p className="mt-4 font-body text-marketing-muted">
              First checked {FIRST_VERIFIED_ON_LABEL}, last checked <Verified />
              .{" "}
              <ExternalLink
                href={`${repositoryUrl}/issues/new?title=Typeform%20comparison%20correction`}
              >
                Report a mistake
              </ExternalLink>
            </p>
          </div>
        </div>
        <div className="mt-10 grid gap-10 font-body sm:grid-cols-2 lg:grid-cols-4">
          {typeformSourceGroups.map((group) => (
            <div key={group.title}>
              <h3 className="font-display text-xl font-semibold">
                {group.title}
              </h3>
              <ul className="mt-3 grid gap-2 text-[0.9375rem]">
                {group.ids.map((id) => (
                  <li key={id}>
                    <ExternalLink href={typeformSources[id].url}>
                      {typeformSources[id].label}
                    </ExternalLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div>
            <h3 className="font-display text-xl font-semibold">ConvoForm</h3>
            <ul className="mt-3 grid gap-2 text-[0.9375rem]">
              {convoformSourceList.map((source) => (
                <li key={source.url}>
                  <ExternalLink href={source.url}>{source.label}</ExternalLink>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      <FaqSection items={faqs} title="Before you choose" />

      <Section className="pt-0 sm:pt-0 lg:pt-0" labelledBy="next-heading">
        <h2 id="next-heading" className="font-display text-3xl font-bold">
          See it on a form like yours
        </h2>
        <ul className="mt-4 flex flex-wrap gap-x-8">
          <li>
            <ArrowLink href={studyAbroadUseCasePath}>
              Open the study-abroad use case
            </ArrowLink>
          </li>
          <li>
            <ArrowLink href={jobApplicationUseCasePath}>
              Open the job-application use case
            </ArrowLink>
          </li>
          <li>
            <ArrowLink href={articlesPath}>Read the articles</ArrowLink>
          </li>
        </ul>
      </Section>

      <ClosingCta question="Want to see the difference on a real form?" />
    </main>
  );
}
