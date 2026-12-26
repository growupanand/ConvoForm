import { ClosingCta } from "@/components/marketing/closingCta";
import { PageHero } from "@/components/marketing/pageHero";
import { Phone } from "@/components/marketing/phone";
import { DeliveryLog } from "@/components/marketing/sampleTables";
import { HowItWorks } from "@/components/marketing/scenes/howItWorks";
import { ThemeSwitcher } from "@/components/marketing/scenes/themeSwitcher";
import {
  ArrowLink,
  Container,
  Exchange,
  ProductShot,
  RegisterButton,
  Section,
  SectionTitle,
} from "@/components/marketing/ui";
import { createPageMetadata } from "@/lib/marketingMetadata";
import {
  conversationsFeaturePath,
  featuresPath,
  formBuilderFeaturePath,
  integrationsFeaturePath,
  openSourcePath,
  responsesFeaturePath,
  sharingFeaturePath,
} from "@/lib/marketingPaths";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

export const metadata = createPageMetadata({
  title: "Features",
  description:
    "Everything ConvoForm does today: AI follow-ups, nine answer types, English and Hindi, Google Sheets, webhooks, summaries, analytics, personal links and self-hosting.",
  path: featuresPath,
});

const groups: ReadonlyArray<{
  id: string;
  title: string;
  href: string;
  link: string;
  features: ReadonlyArray<string>;
  visual: ReactNode;
  tone: string;
}> = [
  {
    id: "conversations",
    title: "The conversation",
    href: conversationsFeaturePath,
    link: "How conversations work",
    tone: "bg-marketing-paper",
    features: [
      "One question at a time",
      "Follow-ups when an answer is unclear",
      "Text, choice, number, date and rating",
      "Files, photos and recorded video",
      "Repeating groups",
      "English and Hindi",
      "Six tones, or your own",
      "Works in any phone browser",
    ],
    visual: (
      <Exchange
        className="bg-marketing-mist"
        messages={[
          { from: "form", text: "How long have you worked in sales?" },
          { from: "person", text: "a while" },
          { from: "follow-up", text: "Roughly how many years would that be?" },
          { from: "person", text: "6 or so" },
        ]}
        field="Experience"
        saved="About 6 years"
      />
    ),
  },
  {
    id: "builder",
    title: "The builder",
    href: formBuilderFeaturePath,
    link: "See the form builder",
    tone: "bg-marketing-mist",
    features: [
      "Drafts from a description",
      "Seven starter prompts",
      "Google Forms import",
      "Start from Sheets or Excel",
      "Themes, colours and corners",
      "Your logo, welcome and ending",
      "Test with AI before you publish",
      "Version history",
    ],
    visual: <ThemeSwitcher />,
  },
  {
    id: "responses",
    title: "The responses",
    href: responsesFeaturePath,
    link: "See responses and analytics",
    tone: "bg-marketing-paper",
    features: [
      "Clean answers beside the full chat",
      "A short AI summary",
      "Questions people asked you",
      "Tone, sentiment and lead labels",
      "Completed, abandoned and bounced",
      "Live view of answers in progress",
      "Email for each response",
      "CSV export",
    ],
    visual: (
      <ProductShot
        name="analytics"
        sizes="(min-width: 1024px) 680px, (min-width: 640px) 100vw, 150vw"
        alt="Response metrics for a form"
      />
    ),
  },
  {
    id: "integrations",
    title: "The hand-off",
    href: integrationsFeaturePath,
    link: "See integrations",
    tone: "bg-marketing-mist",
    features: [
      "A new Google Sheets row each time",
      "Your Excel file, filled in",
      "Signed webhooks with retries",
      "Delivery log for each endpoint",
      "Works with Zapier, Make and n8n",
    ],
    visual: <DeliveryLog />,
  },
  {
    id: "sharing",
    title: "The link",
    href: sharingFeaturePath,
    link: "See sharing",
    tone: "bg-marketing-paper",
    features: [
      "One public link, no sign-up to answer",
      "Up to 20 hidden fields",
      "Personal welcome and end screens",
      "Up to 5,000 links from a spreadsheet",
      "Links that open in Hindi",
      "Answers inside Telegram",
    ],
    visual: (
      <div className="mx-auto grid max-w-[28rem] grid-cols-2 gap-5">
        <Phone screen="budget" alt="A budget question on a phone" />
        <Phone screen="hi" alt="The welcome screen in Hindi" className="mt-8" />
      </div>
    ),
  },
];

export default function FeaturesPage() {
  return (
    <main className="min-w-0">
      <PageHero
        title="Everything ConvoForm does today"
        lead="This is what's live now, with nothing from a roadmap. Every feature is free while ConvoForm is in beta."
        actions={<RegisterButton variant="primary" />}
      />

      <Section
        defer
        id="how-it-works"
        tone="mist"
        labelledBy="how-heading"
        containerClassName="px-0 pb-0 pt-12 sm:px-0 sm:pb-0 sm:pt-14 lg:px-0 lg:pb-0 lg:pt-16"
      >
        <SectionTitle id="how-heading" className="px-5 sm:px-8 lg:px-12">
          The whole picture
        </SectionTitle>
        <div className="mt-8">
          <HowItWorks />
        </div>
      </Section>

      {groups.map((group, index) => (
        <section
          key={group.id}
          id={group.id}
          aria-labelledby={`${group.id}-heading`}
          className={cn(
            "scroll-mt-16 border-t border-marketing-hair [contain-intrinsic-size:auto_40rem] [content-visibility:auto]",
            group.tone,
          )}
        >
          <Container
            rails
            className={cn(
              "grid items-center gap-10 py-16 sm:py-20 lg:gap-16 lg:py-24",
              index % 2 === 0
                ? "lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
                : "lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]",
            )}
          >
            <div className={cn("min-w-0", index % 2 === 1 && "lg:order-2")}>
              <SectionTitle id={`${group.id}-heading`}>
                {group.title}
              </SectionTitle>
              <ul className="mt-6 border-t border-marketing-hair font-body text-[1.0625rem]">
                {group.features.map((feature) => (
                  <li
                    key={feature}
                    className="border-b border-marketing-hair py-2.5 text-[0.9375rem]"
                  >
                    {feature}
                  </li>
                ))}
              </ul>
              <ArrowLink href={group.href} className="mt-6">
                {group.link}
              </ArrowLink>
            </div>
            <div className="min-w-0">{group.visual}</div>
          </Container>
        </section>
      ))}

      <Section
        defer
        tone="mist"
        labelledBy="own-heading"
        containerClassName="grid gap-6 lg:grid-cols-2 lg:items-end lg:gap-16"
      >
        <SectionTitle id="own-heading">Yours to run</SectionTitle>
        <div>
          <p className="max-w-[60ch] font-body text-[1.0625rem] leading-[1.6] text-marketing-muted">
            ConvoForm is open source under Apache 2.0. Host it with Docker
            Compose, your own PostgreSQL database and your own AI key.
          </p>
          <ArrowLink href={openSourcePath} className="mt-5">
            See the self-hosting steps
          </ArrowLink>
        </div>
      </Section>

      <ClosingCta question="Which form will you build first?" />
    </main>
  );
}
