import { ClosingCta } from "@/components/marketing/closingCta";
import { PageHero } from "@/components/marketing/pageHero";
import { Phone } from "@/components/marketing/phone";
import { ToneSwitcher } from "@/components/marketing/scenes/toneSwitcher";
import {
  ButtonLink,
  CheckList,
  Exchange,
  Lead,
  ProductShot,
  RegisterButton,
  Section,
  SectionTitle,
  SpecList,
  Split,
} from "@/components/marketing/ui";
import { createPageMetadata } from "@/lib/marketingMetadata";
import {
  conversationsFeaturePath,
  demoPath,
  featuresPath,
} from "@/lib/marketingPaths";
import { NextFeature } from "../_components/nextFeature";

export const metadata = createPageMetadata({
  title: "AI conversations",
  description:
    "ConvoForm asks one question at a time, checks each answer against what you asked for, and follows up when something is missing. English and Hindi, six tones.",
  path: conversationsFeaturePath,
});

const answerTypes = [
  { term: "Text", detail: "Short or long answers, typed as people talk." },
  {
    term: "Multiple choice",
    detail: "One or several options, with an “Other” people can fill in.",
  },
  {
    term: "Number",
    detail:
      "Minimum, maximum and step. Show it as a slider, and add a prefix or suffix such as ₹ or km.",
  },
  {
    term: "Date",
    detail: "A calendar, or typed words. Add a time if you need one.",
  },
  { term: "Rating", detail: "Stars, hearts or thumbs." },
  {
    term: "File upload",
    detail:
      "One PDF or JPG up to 5 MB in each response. You can open it for 30 days.",
  },
  {
    term: "Video",
    detail:
      "Recorded in the browser, from 15 seconds to 3 minutes. One video question per form.",
  },
  {
    term: "Photo",
    detail:
      "From the camera or the gallery. Location data is removed when the photo is resized.",
  },
  {
    term: "Repeating group",
    detail:
      "The same few questions for each entry, such as a name and phone number for every reference.",
  },
];

export default function AiConversationsPage() {
  return (
    <main className="min-w-0">
      <PageHero
        breadcrumb={[
          { label: "Features", href: featuresPath },
          { label: "AI conversations" },
        ]}
        title="It asks. It listens. It asks again."
        lead="Your form reads each answer before it moves on. If the answer doesn't cover what you asked for, the next message is a follow-up, not the next field."
        actions={
          <>
            <RegisterButton variant="primary" />
            <ButtonLink href={demoPath} variant="outline">
              Try a live form
            </ButtonLink>
          </>
        }
        visual={
          <Exchange
            messages={[
              { from: "form", text: "When could you start with us?" },
              { from: "person", text: "soon" },
              {
                from: "follow-up",
                text: "Good to hear! Are you serving notice now? If so, what's your last working day?",
              },
              { from: "person", text: "no notice, free from Monday" },
            ]}
            field="Notice period"
            saved="Immediate"
          />
        }
      />

      <Section defer labelledBy="rules-heading">
        <Split
          id="rules-heading"
          title="You decide what a good answer is"
          visual={
            <div className="grid gap-4">
              <div className="rounded-xl bg-marketing-mist p-6 sm:p-8">
                <p className="font-body text-sm text-marketing-text">
                  What you write in the editor
                </p>
                <p className="mt-2 font-display text-2xl font-semibold leading-tight">
                  “Total budget in rupees. A range is fine. Ask whether it
                  includes furniture.”
                </p>
              </div>
              <CheckList
                className="px-2 text-marketing-muted"
                items={[
                  "“10 to 12 lakh with furniture” is saved and the form moves on",
                  "“10” gets a question about lakh and furniture",
                  "“what do people usually spend?” gets an easier version of the question, not an error",
                ]}
              />
            </div>
          }
        >
          <Lead>
            Every field has a plain-language description. The AI uses it to word
            the question and to judge whether the answer is complete.
          </Lead>
          <Lead>
            There are no branches to draw. The follow-up is written during the
            conversation, from what the person actually said.
          </Lead>
          <Lead>
            AI can still misread an answer, so ConvoForm keeps the full
            conversation next to every saved value.
          </Lead>
        </Split>
      </Section>

      <Section defer tone="mist" labelledBy="tone-heading">
        <Split
          id="tone-heading"
          title="It can sound like you"
          flip
          visual={<ToneSwitcher />}
        >
          <Lead>
            A clinic and a comedy club shouldn&apos;t ask for your name the same
            way. Choose one of six tones, or describe your own.
          </Lead>
          <Lead>
            The tone changes how questions read. It never changes what the form
            asks for or which answers it accepts.
          </Lead>
        </Split>
      </Section>

      <Section defer labelledBy="language-heading">
        <div className="grid items-end gap-6 lg:grid-cols-2 lg:gap-16">
          <SectionTitle id="language-heading">
            One form in English and Hindi
          </SectionTitle>
          <Lead>
            Translate your form with AI, then edit any line yourself. People
            pick a language on the welcome screen, or you send a link that opens
            in theirs.
          </Lead>
        </div>
        <div className="mt-12 grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_13rem_13rem]">
          <ProductShot
            name="languages"
            alt="Language settings: each English line of the form next to its editable Hindi translation"
            sizes="(min-width: 1024px) 740px, (min-width: 640px) 100vw, 150vw"
          />
          <div className="grid grid-cols-2 gap-4 lg:contents">
            <Phone screen="hi" alt="Welcome screen of the form in Hindi" />
            <Phone screen="hiq" alt="A question from the form in Hindi" />
          </div>
        </div>
        <Lead className="mt-8">
          Choices are saved in your default language, so one filter covers both.
          Typed answers stay exactly as the person wrote them.
        </Lead>
      </Section>

      <Section defer tone="mist" labelledBy="types-heading">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-16">
          <div>
            <div className="lg:sticky lg:top-24">
              <SectionTitle id="types-heading">
                Nine ways to answer
              </SectionTitle>
              <Phone
                screen="refs"
                alt="A repeating group on a phone, collecting a name and phone number for each reference"
                className="mt-8 hidden aspect-[10/15] max-w-[15rem] lg:flex"
              />
            </div>
          </div>
          <SpecList items={answerTypes} />
        </div>
      </Section>

      <NextFeature current={conversationsFeaturePath} />
      <ClosingCta question="Which answer do you always have to chase?" />
    </main>
  );
}
