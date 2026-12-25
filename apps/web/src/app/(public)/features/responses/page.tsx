import { ClosingCta } from "@/components/marketing/closingCta";
import { PageHero } from "@/components/marketing/pageHero";
import {
  CheckList,
  Lead,
  ProductShot,
  RegisterButton,
  Section,
  SectionTitle,
  SpecList,
  Split,
} from "@/components/marketing/ui";
import { createPageMetadata } from "@/lib/marketingMetadata";
import { featuresPath, responsesFeaturePath } from "@/lib/marketingPaths";
import { NextFeature } from "../_components/nextFeature";

export const metadata = createPageMetadata({
  title: "Form responses and analytics",
  description:
    "Read clean answers, a short AI summary and the full conversation side by side. See where people stop, get labels for tone, sentiment and lead temperature, and export to CSV.",
  path: responsesFeaturePath,
});

const detailParts = [
  { name: "TLDR", detail: "A few lines on who this is and what they want." },
  {
    name: "User inquiries",
    detail: "Questions the person asked you, so none get lost in the chat.",
  },
  { name: "Collected information", detail: "The saved value for every field." },
  {
    name: "Journey",
    detail:
      "When they started, finished or gave up, and whether your webhook delivered.",
  },
  { name: "Tracking", detail: "The values that came in on the link." },
] as const;

function LabelRow({
  name,
  values,
}: { name: string; values: ReadonlyArray<string> }) {
  return (
    <div className="grid gap-3 border-b border-marketing-hair py-5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:items-center">
      <dt className="font-display text-xl font-semibold">{name}</dt>
      <dd className="flex flex-wrap gap-2 font-body text-[0.9375rem]">
        {values.map((value) => (
          <span
            key={value}
            className="rounded-full bg-marketing-paper px-3.5 py-1.5"
          >
            {value}
          </span>
        ))}
      </dd>
    </div>
  );
}

export default function ResponsesPage() {
  return (
    <main className="min-w-0">
      <PageHero
        tone="night"
        breadcrumb={[
          { label: "Features", href: featuresPath },
          { label: "Responses" },
        ]}
        title="Know what they said, and what they meant"
        lead="Each response gives you the clean answers, a short summary and the full conversation. Skim the first two, and check the third when it matters."
        actions={<RegisterButton variant="answer" />}
      />

      <Section
        tone="night"
        labelledBy="detail-heading"
        className="pt-0 sm:pt-0 lg:pt-0"
      >
        <div className="grid gap-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)] lg:gap-14">
          <ProductShot
            name="response-detail"
            onDark
            priority
            sizes="(min-width: 1024px) 740px, (min-width: 640px) 100vw, 150vw"
            alt="One response in ConvoForm, with a timeline, summary, collected answers, labels and the full chat"
          />
          <div className="lg:pt-6">
            <SectionTitle id="detail-heading" className="text-4xl lg:text-5xl">
              What&apos;s on the page
            </SectionTitle>
            <CheckList
              onDark
              className="mt-6 gap-5 text-white/90"
              items={detailParts.map((part) => (
                <span key={part.name}>
                  <strong className="font-semibold">{part.name}.</strong>{" "}
                  {part.detail}
                </span>
              ))}
            />
          </div>
        </div>
      </Section>

      <Section tone="sky" labelledBy="labels-heading">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <div>
            <SectionTitle id="labels-heading">
              Labels that tell you where to look first
            </SectionTitle>
            <Lead className="mt-5">
              When a conversation finishes, AI labels it. If it isn&apos;t
              confident, it leaves the label off.
            </Lead>
            <Lead className="mt-4">
              Labels describe the conversation. They don&apos;t accept, reject
              or rank anyone. That stays with you.
            </Lead>
          </div>
          <dl className="border-t border-marketing-hair">
            <LabelRow
              name="Tone"
              values={[
                "Formal",
                "Casual",
                "Enthusiastic",
                "Frustrated",
                "Neutral",
              ]}
            />
            <LabelRow
              name="Sentiment"
              values={["Positive", "Neutral", "Mixed", "Negative"]}
            />
            <LabelRow
              name="Lead temperature"
              values={["Hot lead", "Warm lead", "Cold lead"]}
            />
            <LabelRow
              name="Your own tags"
              values={["Up to 3 tags", "2 to 6 options each", "Experimental"]}
            />
          </dl>
        </div>
      </Section>

      <Section labelledBy="analytics-heading">
        <Split
          id="analytics-heading"
          title="See who finished and who walked away"
          wideVisual
          visual={
            <ProductShot
              name="analytics"
              sizes="(min-width: 1024px) 680px, (min-width: 640px) 100vw, 150vw"
              alt="Response metrics: people answering now, completed, abandoned, average completion time, bounce rate and a breakdown of a multiple choice question"
            />
          }
        >
          <Lead>
            Completed, abandoned and bounced responses are counted separately,
            and the page updates while people answer.
          </Lead>
          <Lead>
            Choice, rating and number questions get their own breakdown. For
            anyone who left early, open the response to see the last question
            they reached.
          </Lead>
        </Split>
      </Section>

      <Section tone="sky" labelledBy="table-heading">
        <div className="grid gap-6 lg:grid-cols-2 lg:items-end lg:gap-16">
          <SectionTitle id="table-heading">
            A table you can take with you
          </SectionTitle>
          <Lead>
            One row per response and one column per field, with status, channel,
            language and labels. Export all of it to CSV.
          </Lead>
        </div>
        <ProductShot
          name="responses-table"
          className="mt-12"
          alt="Table of form responses with status, channel, language, labels and each collected answer"
        />
        <div className="mt-14">
          <SpecList
            items={[
              {
                term: "Live answers",
                detail:
                  "Responses appear as they happen, including the ones still in progress.",
              },
              {
                term: "Email alerts",
                detail: "Get an email each time someone completes your form.",
              },
              {
                term: "Teams",
                detail:
                  "Forms and responses belong to an organization. Invite people as admins or members.",
              },
            ]}
          />
        </div>
      </Section>

      <NextFeature current={responsesFeaturePath} />
      <ClosingCta question="What would you do with clear answers?" />
    </main>
  );
}
