import { JsonLd } from "@/components/common/jsonLd";
import { ClosingCta } from "@/components/marketing/closingCta";
import { FaqSection } from "@/components/marketing/faqSection";
import { AnswerLab } from "@/components/marketing/scenes/answerLab";
import { DestinationsScene } from "@/components/marketing/scenes/destinationsScene";
import { DraftScene } from "@/components/marketing/scenes/draftScene";
import { HeroStage } from "@/components/marketing/scenes/heroStage";
import {
  ArrowLink,
  ButtonLink,
  CheckList,
  Lead,
  PageTitle,
  Phone,
  ProductShot,
  RegisterButton,
  Section,
  SectionTitle,
  Split,
} from "@/components/marketing/ui";
import {
  conversationsFeaturePath,
  customerFeedbackUseCasePath,
  demoPath,
  formBuilderFeaturePath,
  integrationsFeaturePath,
  jobApplicationUseCasePath,
  leadCaptureUseCasePath,
  openSourcePath,
  repositoryUrl,
  responsesFeaturePath,
  studyAbroadUseCasePath,
} from "@/lib/marketingPaths";
import {
  createFaqPageJsonLd,
  softwareApplicationJsonLd,
} from "@/lib/structuredData";
import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { DemoSection } from "./_components/demoSection";
import { FAQ_ITEMS } from "./_components/faq/content";
import {
  FOUNDER_NAME,
  FOUNDER_NOTE_QUOTE,
  FOUNDER_ROLE,
} from "./_components/founder/content";
import { FounderPhoto } from "./_components/founder/founderPhoto";

const title = "ConvoForm | Create Conversational Forms";
const description =
  "ConvoForm turns a static form into a short conversation. AI drafts the form, respondents answer in chat, and vague answers get a follow-up before they are saved.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/" },
  twitter: {
    card: "summary_large_image",
    title: { absolute: title },
    description,
  },
  openGraph: { title: { absolute: title }, description },
};

const answerScreens = [
  {
    screen: "space",
    label: "Choices",
    alt: "Form on a phone asking which kind of space the project is for, with tappable choices",
  },
  {
    screen: "date",
    label: "Dates",
    alt: "Form on a phone asking for a start date, with a calendar",
  },
  {
    screen: "rating",
    label: "Ratings",
    alt: "Form on a phone asking for a star rating",
  },
  {
    screen: "video",
    label: "Video replies",
    alt: "Form on a phone inviting a recorded video answer",
  },
  {
    screen: "file",
    label: "Files",
    alt: "Form on a phone asking for a file upload",
  },
  {
    screen: "hiq",
    label: "Hindi",
    alt: "The same form asking its question in Hindi",
  },
] as const;

const useCases = [
  {
    name: "Lead capture",
    detail: "Budget, timing and scope, clear before you call back",
    href: leadCaptureUseCasePath,
  },
  {
    name: "Customer feedback",
    detail: "“It was ok” becomes the thing you can fix",
    href: customerFeedbackUseCasePath,
  },
  {
    name: "Job applications",
    detail: "CTC, notice period and location in units you can compare",
    href: jobApplicationUseCasePath,
  },
  {
    name: "Study-abroad intake",
    detail: "Marks with a scale, budgets with a currency",
    href: studyAbroadUseCasePath,
  },
] as const;

export default function Home() {
  return (
    <main className="min-w-0">
      <JsonLd data={softwareApplicationJsonLd} />
      <JsonLd data={createFaqPageJsonLd(FAQ_ITEMS)} />

      <section data-tone="dark" className="bg-marketing-blue-600 text-white">
        <HeroStage>
          <PageTitle className="text-[clamp(3.25rem,8vw,6rem)] leading-[0.9]">
            Forms that talk back.
          </PageTitle>
          <p className="mt-6 max-w-[34rem] font-body text-lg leading-[1.55] text-white sm:text-xl">
            ConvoForm asks one question at a time. When an answer is unclear, it
            asks again, politely. You get a clean row instead of a guess.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <RegisterButton variant="answer" />
            <ButtonLink href={demoPath} variant="outlineDark">
              Try a live form
            </ButtonLink>
          </div>
          <p className="mt-4 font-body text-sm text-white">
            Free in beta. No credit card. Open source.
          </p>
        </HeroStage>
      </section>

      <Section tone="sky" labelledBy="lab-heading" className="mt-12 lg:mt-16">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:gap-16">
          <SectionTitle id="lab-heading">
            People answer forms the way they talk
          </SectionTitle>
          <Lead>
            A text box accepts anything. ConvoForm checks each answer against
            what you asked for, and follows up when something is missing.
          </Lead>
        </div>
        <div className="mt-10">
          <AnswerLab />
        </div>
      </Section>

      <Section labelledBy="build-heading">
        <Split
          id="build-heading"
          title={
            <>
              Describe the form.
              <br />
              Get a draft.
            </>
          }
          visual={<DraftScene />}
        >
          <Lead>
            Write what you need in plain words. AI picks the questions and field
            types, and you edit the draft before anyone sees it.
          </Lead>
          <CheckList
            className="text-marketing-muted"
            items={[
              "Import a form you already have in Google Forms",
              "Start from a Google Sheet or an Excel file",
              "Begin with one of seven ready-made prompts",
              "Or build it field by field",
            ]}
          />
          <div>
            <ArrowLink href={formBuilderFeaturePath}>
              See the form builder
            </ArrowLink>
          </div>
        </Split>
        <ProductShot
          name="editor"
          className="mt-14 lg:mt-20"
          alt="The ConvoForm editor: fields on the left, the welcome screen and questions in the middle, and design settings on the right"
        />
      </Section>

      <section
        aria-labelledby="answers-heading"
        className="bg-marketing-sky py-16 sm:py-20 lg:py-28"
      >
        <div className="mx-auto grid w-full max-w-[1240px] gap-5 px-5 sm:px-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:gap-16">
          <SectionTitle id="answers-heading">
            Tap, type, record or upload
          </SectionTitle>
          <div>
            <Lead>
              Each question gets the right input, in English or Hindi. It all
              runs in the phone&apos;s browser, with nothing to install.
            </Lead>
            <ArrowLink href={conversationsFeaturePath} className="mt-4">
              See how conversations work
            </ArrowLink>
          </div>
        </div>
        <ul
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region needs to be reachable by keyboard
          tabIndex={0}
          aria-label="Answer types"
          className="mx-auto mt-10 flex w-full max-w-[1240px] snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-4 sm:scroll-px-8 sm:gap-6 sm:px-8 xl:grid xl:grid-cols-6 xl:gap-4 xl:overflow-visible"
        >
          {answerScreens.map((item) => (
            <li
              key={item.screen}
              className="w-[13.5rem] shrink-0 snap-start xl:w-auto"
            >
              <Phone screen={item.screen} alt={item.alt} sizes="216px" />
              <p className="mt-3 text-center font-display text-xl font-semibold">
                {item.label}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <Section tone="night" labelledBy="responses-heading">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionTitle id="responses-heading">
              Read the summary first, then the whole chat
            </SectionTitle>
            <Lead className="mt-5 text-white/85">
              Every response opens with the clean answers and a short summary.
              The full conversation sits next to them, so you can always check
              what the person really said.
            </Lead>
            <CheckList
              onDark
              className="mt-7 text-white/85"
              items={[
                "Questions the respondent asked, pulled out for you to answer",
                "Labels for tone, sentiment and how warm a lead looks",
                "Unfinished conversations, with the point where they stopped",
                "Live view while someone is still answering",
              ]}
            />
            <ButtonLink
              href={responsesFeaturePath}
              variant="outlineDark"
              className="mt-8"
            >
              See responses
            </ButtonLink>
          </div>
          <ProductShot
            name="response-detail"
            onDark
            sizes="(min-width: 1024px) 700px, (min-width: 640px) 100vw, 150vw"
            alt="A response in ConvoForm: collected answers, a short summary, the respondent's own questions, labels and the full conversation"
          />
        </div>
      </Section>

      <Section labelledBy="destinations-heading">
        <Split
          id="destinations-heading"
          title="One answer, everywhere you need it"
          flip
          visual={<DestinationsScene />}
        >
          <Lead>
            Finished conversations go to the tools you already work in. Connect
            a Google Sheet once and each new response adds a row.
          </Lead>
          <Lead>
            Webhooks are signed and retried, so they work with your own server
            as well as Zapier, Make and n8n.
          </Lead>
          <div>
            <ArrowLink href={integrationsFeaturePath}>
              See integrations
            </ArrowLink>
          </div>
        </Split>
      </Section>

      <Section
        id="use-cases"
        tone="answer"
        labelledBy="use-cases-heading"
        className="lg:py-24"
      >
        <SectionTitle id="use-cases-heading">
          Useful when a vague answer costs you a phone call
        </SectionTitle>
        <ul className="mt-10 border-t border-marketing-ink/25">
          {useCases.map((item) => (
            <li key={item.href} className="border-b border-marketing-ink/25">
              <Link
                href={item.href}
                className="group grid items-center gap-x-8 gap-y-1 py-6 sm:grid-cols-[minmax(0,5fr)_minmax(0,6fr)_auto]"
              >
                <span className="font-display text-3xl font-bold leading-tight sm:text-4xl">
                  {item.name}
                </span>
                <span className="font-body text-base leading-normal sm:text-lg">
                  {item.detail}
                </span>
                <ArrowRight
                  aria-hidden="true"
                  className="hidden size-7 transition-transform duration-200 group-hover:translate-x-1.5 motion-reduce:transition-none sm:block"
                />
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="demo" labelledBy="demo-heading" className="overflow-x-clip">
        <SectionTitle id="demo-heading" className="text-center">
          Answer one yourself
        </SectionTitle>
        <Lead className="mx-auto mt-4 hidden text-center lg:block">
          This is a real form. Give it a vague answer and watch your response
          appear in the table.
        </Lead>
        <div className="mt-6 font-sans lg:mt-12 lg:min-h-[600px]">
          <DemoSection />
        </div>
      </Section>

      <Section tone="sky" labelledBy="open-heading">
        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <div>
            <SectionTitle id="open-heading">
              Open source, so you can check
            </SectionTitle>
            <Lead className="mt-5">
              Every line is on GitHub under Apache 2.0. Use the hosted version,
              or run ConvoForm on your own server with your own database and AI
              key.
            </Lead>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <ButtonLink href={openSourcePath} variant="ink">
                Self-host ConvoForm
              </ButtonLink>
              <ButtonLink href={repositoryUrl} variant="outline" external>
                View on GitHub
              </ButtonLink>
            </div>
          </div>
          <figure className="rounded-3xl bg-marketing-paper p-7 sm:p-10">
            <blockquote className="font-display text-2xl font-medium leading-[1.25] sm:text-[1.75rem]">
              <p>{FOUNDER_NOTE_QUOTE}</p>
            </blockquote>
            <figcaption className="mt-7 flex flex-wrap items-center gap-4 font-body">
              <FounderPhoto />
              <span>
                <span className="block font-semibold">{FOUNDER_NAME}</span>
                <span className="block text-sm text-marketing-text">
                  {FOUNDER_ROLE}
                </span>
              </span>
              <a
                href="https://peerlist.io/growupanand/project/convoform?utm_source=convoform.com"
                target="_blank"
                rel="noopener noreferrer nofollow"
                aria-label="ConvoForm on Peerlist: number 2 in the March 2024 spotlight"
                className="ml-auto rounded-full"
              >
                <Image
                  src="/images/winnerPeerlist.svg"
                  alt=""
                  width={76}
                  height={75}
                />
              </a>
            </figcaption>
          </figure>
        </div>
      </Section>

      <FaqSection items={FAQ_ITEMS} />

      <ClosingCta question="What would you like to ask people?" />
    </main>
  );
}
