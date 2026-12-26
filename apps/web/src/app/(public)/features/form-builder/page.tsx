import { ClosingCta } from "@/components/marketing/closingCta";
import { PageHero } from "@/components/marketing/pageHero";
import { DraftScene } from "@/components/marketing/scenes/draftScene";
import { EditorMock } from "@/components/marketing/scenes/editorMock";
import { ThemeSwitcher } from "@/components/marketing/scenes/themeSwitcher";
import {
  CheckList,
  Lead,
  RegisterButton,
  Section,
  SectionTitle,
  SpecList,
  Split,
} from "@/components/marketing/ui";
import { betaLimits } from "@/lib/marketingLimits";
import { createPageMetadata } from "@/lib/marketingMetadata";
import { featuresPath, formBuilderFeaturePath } from "@/lib/marketingPaths";
import { NextFeature } from "../_components/nextFeature";

export const metadata = createPageMetadata({
  title: "AI form builder",
  description:
    "Describe a form and AI drafts the fields. Import a Google Form, start from a spreadsheet, pick a theme, test the conversation, then publish with version history.",
  path: formBuilderFeaturePath,
});

const prompts = [
  "Job application",
  "Contact",
  "Product feedback",
  "Event registration",
  "Lead generation",
  "Customer survey",
  "Support request",
];

export default function FormBuilderPage() {
  return (
    <main className="min-w-0">
      <PageHero
        breadcrumb={[
          { label: "Features", href: featuresPath },
          { label: "Form builder" },
        ]}
        title="Say what you need. Edit what you get."
        lead="Write a sentence or two about your form. AI drafts the questions, picks the field types and hands you something you can change."
        actions={<RegisterButton>Draft a form</RegisterButton>}
      />

      <Section
        defer
        tone="mist"
        labelledBy="draft-heading"
        containerClassName="lg:py-16"
      >
        <h2 id="draft-heading" className="sr-only">
          Drafts from a description
        </h2>
        <DraftScene />
      </Section>

      <Section defer labelledBy="starts-heading">
        <SectionTitle id="starts-heading" className="max-w-[18ch]">
          Four ways in, none of them a blank page
        </SectionTitle>
        <div className="mt-10">
          <SpecList
            items={[
              {
                term: "Describe it",
                detail: `Type what the form is for. The free beta includes ${betaLimits.aiForms} AI drafts a month, with up to ${betaLimits.aiFields} fields in each.`,
              },
              {
                term: "Use a starter prompt",
                detail: `${prompts.join(", ")}. Each one is a full description you can edit first.`,
              },
              {
                term: "Import a Google Form",
                detail:
                  "Choose a form from your Drive. Its questions become conversation fields, and your original stays as it is.",
              },
              {
                term: "Start from a spreadsheet",
                detail:
                  "Pick a Google Sheet or upload an Excel file. Choose the columns to ask about, and finished answers go back into those columns.",
              },
            ]}
          />
          <p className="mt-6 font-body text-marketing-muted">
            Prefer to start clean? Add fields one by one, as in any form
            builder.
          </p>
        </div>
      </Section>

      <Section defer tone="mist" labelledBy="editor-heading">
        <div className="grid gap-6 lg:grid-cols-2 lg:items-end lg:gap-16">
          <SectionTitle id="editor-heading">
            Fields, conversation and design on one screen
          </SectionTitle>
          <Lead>
            Edit on the left and see the form in the middle. Press “Test with
            AI” to talk to your draft before anybody else does.
          </Lead>
        </div>
        <div className="mt-12">
          <EditorMock />
        </div>
      </Section>

      <Section defer labelledBy="design-heading">
        <Split
          id="design-heading"
          title="Seven themes, or your own colours"
          visual={<ThemeSwitcher />}
        >
          <Lead>
            Start from a preset, then change the colours, text size and corners.
            The editor warns you when a colour pair is hard to read.
          </Lead>
          <CheckList
            className="text-marketing-muted"
            items={[
              "Your organization's name and logo at the top",
              "A welcome screen you write yourself",
              "An ending with your message and a button to your site",
            ]}
          />
        </Split>
      </Section>

      <Section defer tone="mist" labelledBy="publish-heading">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <div>
            <SectionTitle id="publish-heading">
              Change a live form without breaking it
            </SectionTitle>
            <Lead className="mt-5">
              Drafts save as you type. Nobody sees them until you publish.
            </Lead>
          </div>
          <SpecList
            items={[
              {
                term: "Every publish is a version",
                detail:
                  "Open the history to see what your form looked like at any point.",
              },
              {
                term: "Mid-conversation is safe",
                detail:
                  "Someone who started on version 3 finishes on version 3, even if you publish version 4 while they type.",
              },
              {
                term: "Open and close",
                detail:
                  "One switch stops new responses. Your form and its answers stay where they are.",
              },
              {
                term: "Made for a desk",
                detail:
                  "Build on a computer. The editor needs the space, so it doesn't run on phones. Your respondents can use any phone.",
              },
            ]}
          />
        </div>
      </Section>

      <NextFeature current={formBuilderFeaturePath} />
      <ClosingCta
        question="What is your form for?"
        registerLabel="Describe it to ConvoForm"
      />
    </main>
  );
}
