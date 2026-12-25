import { JsonLd } from "@/components/common/jsonLd";
import { ClosingCta } from "@/components/marketing/closingCta";
import { FaqSection } from "@/components/marketing/faqSection";
import {
  ButtonLink,
  CheckList,
  Container,
  Lead,
  PageTitle,
  RegisterButton,
  Section,
  SectionTitle,
  SpecList,
} from "@/components/marketing/ui";
import { betaLimits } from "@/lib/marketingLimits";
import { createPageMetadata } from "@/lib/marketingMetadata";
import {
  openSourcePath,
  pricingPath,
  typeformComparePath,
} from "@/lib/marketingPaths";
import { createFaqPageJsonLd } from "@/lib/structuredData";
import Link from "next/link";

export const metadata = createPageMetadata({
  title: "Pricing",
  description: `ConvoForm is free while in beta: every feature, ${betaLimits.responses} responses, ${betaLimits.forms} forms, no credit card. Or self-host the open-source version.`,
  path: pricingPath,
});

const limits = [
  {
    value: String(betaLimits.responses),
    label: "responses in total for your organization",
  },
  { value: String(betaLimits.forms), label: "forms" },
  { value: String(betaLimits.aiForms), label: "AI form drafts a month" },
  { value: betaLimits.fileStorage, label: "of uploaded files" },
] as const;

const included = [
  "AI follow-ups on unclear answers",
  "All nine answer types, video and photo included",
  "English and Hindi forms",
  "Google Forms import",
  "Google Sheets, Excel and CSV",
  "Signed webhooks",
  "Summaries, labels and analytics",
  "Hidden fields and bulk links",
  "Telegram bot",
  "Themes, logo and custom endings",
  "Team members and roles",
  "Version history",
];

const faqs = [
  {
    question: "Is it really free?",
    answer:
      "Yes. ConvoForm is in beta and every feature is free during the beta. There's no paid plan to buy and no credit card to enter.",
  },
  {
    question: "What happens when the beta ends?",
    answer:
      "Prices haven't been announced. If you want to be sure you'll never depend on them, you can run the open-source version on your own server.",
  },
  {
    question: `What if I need more than ${betaLimits.responses} responses?`,
    answer:
      "Self-host ConvoForm with your own database and AI key, or write to contact@convoform.com and describe what you need.",
  },
  {
    question: "Do limits reset every month?",
    answer: `The ${betaLimits.responses} responses are a total for your organization, not a monthly allowance. AI form drafts are counted each month.`,
  },
  {
    question: "How long are uploads kept?",
    answer: `Uploaded files can be up to ${betaLimits.maxFileSize} each and are kept for ${betaLimits.retentionDays} days. Photos and recorded videos have their own storage allowance of 1 GB each and stay until you delete them.`,
  },
  {
    question: "What does self-hosting cost?",
    answer:
      "The software is free under the Apache 2.0 licence. You pay for your own server, your database and what your AI provider charges.",
  },
];

export default function PricingPage() {
  return (
    <main className="min-w-0">
      <JsonLd data={createFaqPageJsonLd(faqs)} />

      <section
        data-tone="dark"
        className="bg-marketing-blue-600 py-12 text-white sm:py-16 lg:py-20"
      >
        <Container>
          <div className="grid items-end gap-8 lg:grid-cols-2 lg:gap-16">
            <div>
              <PageTitle className="text-[clamp(3.25rem,8vw,6rem)] leading-[0.95]">
                Free while we&apos;re in beta
              </PageTitle>
            </div>
            <div>
              <p className="max-w-[34rem] font-body text-lg leading-[1.55] sm:text-xl">
                Every feature, one plan, no credit card. The limits below are
                the whole catch.
              </p>
              <div className="mt-7">
                <RegisterButton variant="answer" />
              </div>
            </div>
          </div>
          <dl className="mt-12 grid overflow-hidden rounded-3xl bg-marketing-paper text-marketing-ink sm:grid-cols-2 lg:grid-cols-4">
            {limits.map((limit) => (
              <div
                key={limit.label}
                className="flex flex-col-reverse justify-end border-b border-marketing-hair-soft p-6 last:border-b-0 sm:p-8 lg:border-b-0 lg:border-r lg:last:border-r-0"
              >
                <dt className="mt-2 font-body text-marketing-muted">
                  {limit.label}
                </dt>
                <dd className="font-display text-5xl font-bold leading-none tracking-[-0.02em] sm:text-6xl">
                  {limit.value}
                </dd>
              </div>
            ))}
          </dl>
        </Container>
      </section>

      <Section labelledBy="included-heading">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <div>
            <SectionTitle id="included-heading">
              Nothing is locked away
            </SectionTitle>
            <Lead className="mt-5">
              There&apos;s no higher tier hiding the useful parts. Try all of it
              with real responses before you decide anything.
            </Lead>
          </div>
          <CheckList
            items={included}
            className="text-[1.0625rem] sm:grid-cols-2 sm:gap-x-8 sm:gap-y-4"
          />
        </div>
      </Section>

      <Section tone="sky" labelledBy="ways-heading">
        <SectionTitle id="ways-heading">Two ways to run it</SectionTitle>
        <div className="mt-10 rounded-3xl bg-marketing-paper">
          <table className="w-full border-collapse text-[0.9375rem] sm:text-base text-left font-body">
            <caption className="sr-only">
              Hosted ConvoForm compared with self-hosted ConvoForm
            </caption>
            <thead>
              <tr className="border-b border-marketing-hair">
                <td className="p-3 pl-5 sm:p-5 sm:pl-8" />
                <th
                  scope="col"
                  className="p-3 py-5 font-display text-xl font-semibold sm:p-5 sm:text-2xl"
                >
                  Hosted
                </th>
                <th
                  scope="col"
                  className="p-3 py-5 font-display text-xl font-semibold sm:p-5 sm:text-2xl"
                >
                  Self-hosted
                </th>
              </tr>
            </thead>
            <tbody>
              {[
                ["Price", "Free in beta", "Free software, your own costs"],
                ["Set-up", "Sign in and start", "Docker Compose"],
                ["Your data", "PostgreSQL in Singapore", "Your own PostgreSQL"],
                ["AI provider", "Included", "Your own API key"],
                ["Updates", "Automatic", "When you pull a new version"],
              ].map(([name, hosted, own]) => (
                <tr
                  key={name}
                  className="border-b border-marketing-hair-soft last:border-b-0"
                >
                  <th
                    scope="row"
                    className="p-3 py-4 pl-5 align-top font-medium text-marketing-text sm:p-5 sm:pl-8"
                  >
                    {name}
                  </th>
                  <td className="p-3 py-4 align-top sm:p-5">{hosted}</td>
                  <td className="p-3 py-4 align-top sm:p-5">{own}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <RegisterButton>Use the hosted version</RegisterButton>
          <ButtonLink href={openSourcePath} variant="outline">
            See self-hosting
          </ButtonLink>
        </div>
      </Section>

      <Section labelledBy="small-print-heading">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-16">
          <div>
            <SectionTitle id="small-print-heading">
              The exact limits
            </SectionTitle>
            <Lead className="mt-5">
              Looking at Typeform too?{" "}
              <Link
                href={typeformComparePath}
                className="font-medium text-marketing-blue-700 underline underline-offset-4"
              >
                Compare the plans
              </Link>
              .
            </Lead>
          </div>
          <SpecList
            items={[
              {
                term: "Responses",
                detail: `${betaLimits.responses} in total for each organization.`,
              },
              {
                term: "Forms",
                detail: `${betaLimits.forms} for each organization.`,
              },
              {
                term: "AI drafts",
                detail: `${betaLimits.aiForms} a month, up to ${betaLimits.aiFields} fields in each. You can add more fields by hand.`,
              },
              {
                term: "File uploads",
                detail: `PDF and JPG, up to ${betaLimits.maxFileSize} each, one per response. ${betaLimits.fileStorage} in total, kept for ${betaLimits.retentionDays} days.`,
              },
              {
                term: "Video",
                detail:
                  "One video question per form, up to 3 minutes. 1 GB in total, kept until you delete them.",
              },
              {
                term: "Photos",
                detail: "1 GB in total, kept until you delete them.",
              },
              {
                term: "Webhooks",
                detail: "Up to 10 endpoints for each form.",
              },
            ]}
          />
        </div>
      </Section>

      <FaqSection items={faqs} title="Pricing questions" />
      <ClosingCta question="Shall we start with your first form?" />
    </main>
  );
}
