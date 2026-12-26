import { JsonLd } from "@/components/common/jsonLd";
import { FaqSection } from "@/components/marketing/faqSection";
import { Phone } from "@/components/marketing/phone";
import { DestinationsScene } from "@/components/marketing/scenes/destinationsScene";
import { DraftScene } from "@/components/marketing/scenes/draftScene";
import { EditorMock } from "@/components/marketing/scenes/editorMock";
import { Finale } from "@/components/marketing/scenes/finale";
import { HeroStage } from "@/components/marketing/scenes/heroStage";
import { HowItWorks } from "@/components/marketing/scenes/howItWorks";
import { ResponseMock } from "@/components/marketing/scenes/responseMock";
import { SectionIntro } from "@/components/marketing/sectionIntro";
import {
  ArrowLink,
  ButtonLink,
  PageTitle,
  RegisterButton,
  Section,
  SectionTitle,
} from "@/components/marketing/ui";
import {
  conversationsFeaturePath,
  demoPath,
  formBuilderFeaturePath,
  integrationsFeaturePath,
  openSourcePath,
  repositoryUrl,
  responsesFeaturePath,
} from "@/lib/marketingPaths";
import {
  createFaqPageJsonLd,
  softwareApplicationJsonLd,
} from "@/lib/structuredData";
import type { Metadata } from "next";
import Image from "next/image";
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

const facts = [
  { name: "Nine answer types", detail: "Text to recorded video" },
  { name: "English and Hindi", detail: "In one form" },
  { name: "Signed webhooks", detail: "Retried and logged" },
  { name: "Apache 2.0", detail: "Hosted or on your server" },
] as const;

const answerScreens = [
  { screen: "budget", label: "Text", alt: "A text answer about budget" },
  { screen: "space", label: "Choice", alt: "Tappable choices for a team" },
  {
    screen: "num",
    label: "Number",
    alt: "A number answer with plus and minus",
  },
  { screen: "date", label: "Date", alt: "A calendar to pick a date" },
  { screen: "rating", label: "Rating", alt: "A five-star rating" },
  { screen: "video", label: "Video", alt: "A question answered with video" },
  { screen: "photo", label: "Photo", alt: "A question answered with a photo" },
  { screen: "file", label: "File", alt: "A file upload for a résumé" },
  { screen: "refs", label: "Repeating group", alt: "A list of references" },
  { screen: "hiq", label: "And in Hindi", alt: "A question asked in Hindi" },
] as const;

const controls = [
  {
    name: "Roles for your team",
    detail:
      "Owners, admins and members. Forms and responses belong to the organization, not to one person's account.",
  },
  {
    name: "Every publish is a version",
    detail:
      "See what a form looked like at any point. People who are halfway through finish on the version they started.",
  },
  {
    name: "Verified delivery",
    detail:
      "Webhooks carry an HMAC-SHA256 signature, are tried up to 8 times, and leave a log you can read.",
  },
  {
    name: "Private recordings",
    detail:
      "Videos and photos open through short-lived links, and only for signed-in members of your organization.",
  },
  {
    name: "Your own server",
    detail:
      "Run it with Docker, your PostgreSQL and your AI provider. Answers then stay under your agreements.",
  },
  {
    name: "Code you can inspect",
    detail:
      "Every line is on GitHub under Apache 2.0, including the prompts that write the follow-ups.",
  },
] as const;

export default function Home() {
  return (
    <main className="min-w-0">
      <JsonLd data={softwareApplicationJsonLd} />
      <JsonLd data={createFaqPageJsonLd(FAQ_ITEMS)} />

      <Section
        className="border-t-0"
        containerClassName="py-10 sm:py-14 lg:py-14"
      >
        <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-14">
          <div className="min-w-0">
            <PageTitle className="text-[clamp(2.75rem,5.8vw,4.75rem)] leading-[1]">
              Forms that talk back.
            </PageTitle>
            <p className="mt-6 max-w-[31rem] font-body text-[1.0625rem] leading-[1.6] text-marketing-muted sm:text-lg">
              ConvoForm asks one question at a time and follows up when an
              answer is unclear. Use it when a vague answer costs you a phone
              call.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <RegisterButton />
              <ButtonLink href={demoPath} variant="outline">
                Try a live form
              </ButtonLink>
            </div>
            <p className="mt-4 font-body text-sm text-marketing-text">
              Free in beta. No credit card. Open source.
            </p>
          </div>
          <div className="min-w-0">
            <HeroStage />
          </div>
        </div>
      </Section>

      <Section
        labelledBy="facts-heading"
        containerClassName="py-0 sm:py-0 lg:py-0 px-0 sm:px-0 lg:px-0"
      >
        <h2 id="facts-heading" className="sr-only">
          ConvoForm at a glance
        </h2>
        <dl className="grid grid-cols-2 font-body lg:grid-cols-4">
          {facts.map((fact) => (
            <div
              key={fact.name}
              className="border-marketing-hair px-5 py-5 odd:border-r max-lg:[&:nth-child(-n+2)]:border-b sm:px-8 lg:border-r lg:px-6 lg:first:pl-12 lg:last:border-r-0"
            >
              <dt className="text-[0.9375rem] font-medium">{fact.name}</dt>
              <dd className="mt-0.5 text-sm text-marketing-text">
                {fact.detail}
              </dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section
        id="how-it-works"
        tone="mist"
        defer
        labelledBy="how-heading"
        containerClassName="px-0 pb-0 sm:px-0 sm:pb-0 lg:px-0 lg:pb-0"
      >
        <SectionIntro
          id="how-heading"
          title="From a form to clean answers"
          className="px-5 sm:px-8 lg:px-12"
          pip="I'm Pip. I ask the questions, so I'll show you around. Try any option in the three columns."
        >
          Bring a form from anywhere, let people answer where they already are,
          and get the result in the tool you use.
        </SectionIntro>
        <div className="mt-10 lg:mt-12">
          <HowItWorks />
        </div>
      </Section>

      <Section defer labelledBy="build-heading">
        <SectionIntro
          id="build-heading"
          title="Describe the form. Get a draft."
        >
          Write what you need in plain words. AI picks the questions and answer
          types, and you edit the draft before anyone sees it.
        </SectionIntro>
        <div className="mt-10">
          <DraftScene />
        </div>
      </Section>

      <Section tone="mist" defer labelledBy="editor-heading">
        <SectionIntro
          id="editor-heading"
          title="Change anything. See it as you type."
          link={
            <ArrowLink href={formBuilderFeaturePath}>
              See the form builder
            </ArrowLink>
          }
        >
          This editor works. Rewrite a question, add one, or give the form your
          own look.
        </SectionIntro>
        <div className="mt-10">
          <EditorMock />
        </div>
      </Section>

      <Section
        defer
        labelledBy="answers-heading"
        containerClassName="px-0 sm:px-0 lg:px-0"
      >
        <SectionIntro
          id="answers-heading"
          title="Tap, type, record or upload"
          className="px-5 sm:px-8 lg:px-12"
          link={
            <ArrowLink href={conversationsFeaturePath}>
              See how conversations work
            </ArrowLink>
          }
        >
          Each question gets the right input. It all runs in the phone&apos;s
          browser, with nothing to install.
        </SectionIntro>
        <ul
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region needs to be reachable by keyboard
          tabIndex={0}
          aria-label="Answer types"
          className="mt-10 flex w-full snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-4 sm:scroll-px-8 sm:gap-6 sm:px-8 lg:grid lg:grid-cols-5 lg:gap-x-6 lg:gap-y-8 lg:overflow-visible lg:px-12 lg:pb-0"
        >
          {answerScreens.map((item) => (
            <li
              key={item.screen}
              className="w-[12.5rem] shrink-0 snap-start lg:w-auto"
            >
              <Phone
                screen={item.screen}
                alt={item.alt}
                className="aspect-[10/15]"
              />
              <p className="mt-3 text-center font-body text-[0.9375rem] font-medium">
                {item.label}
              </p>
            </li>
          ))}
        </ul>
      </Section>

      <Section tone="night" defer labelledBy="responses-heading">
        <SectionIntro
          onDark
          id="responses-heading"
          title="Read the summary first, then the whole chat"
          link={
            <ButtonLink href={responsesFeaturePath} variant="outlineDark">
              See responses
            </ButtonLink>
          }
        >
          Every response opens with the short version. The full conversation is
          on the same page, so you can always check.
        </SectionIntro>
        <div className="mt-12">
          <ResponseMock />
        </div>
      </Section>

      <Section defer labelledBy="destinations-heading">
        <SectionIntro
          id="destinations-heading"
          title="One answer, everywhere you need it"
          link={
            <ArrowLink href={integrationsFeaturePath}>
              See integrations
            </ArrowLink>
          }
        >
          Finished conversations go to the tools you already work in. Connect
          them once for each form.
        </SectionIntro>
        <div className="mt-10">
          <DestinationsScene />
        </div>
      </Section>

      <Section
        id="demo"
        tone="mist"
        labelledBy="demo-heading"
        className="overflow-x-clip"
      >
        <SectionIntro id="demo-heading" title="Answer one yourself">
          This is a real form.{" "}
          <span className="hidden lg:inline">
            Your response shows up on the right as you type, with the country
            and device it came from. Everyone on this page can see that list.
          </span>
          <span className="lg:hidden">
            It opens on its own page, the way your respondents would see it.
          </span>
        </SectionIntro>
        <div className="mt-8 font-sans lg:mt-10 lg:min-h-[640px]">
          <DemoSection />
        </div>
      </Section>

      <Section defer labelledBy="controls-heading">
        <SectionIntro
          id="controls-heading"
          title="Answers you can account for"
          link={
            <ArrowLink href={openSourcePath}>See how to self-host</ArrowLink>
          }
        >
          When people trust your form with their details, someone in your
          company will ask where those details go.
        </SectionIntro>
        <dl className="mt-10 grid border-l border-t border-marketing-hair sm:grid-cols-2 lg:grid-cols-3">
          {controls.map((item) => (
            <div
              key={item.name}
              className="border-b border-r border-marketing-hair p-6 lg:p-7"
            >
              <dt className="font-display text-base font-semibold tracking-[-0.01em]">
                {item.name}
              </dt>
              <dd className="mt-2 font-body text-[0.9375rem] leading-[1.6] text-marketing-muted">
                {item.detail}
              </dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section tone="mist" defer labelledBy="open-heading">
        <figure className="grid gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-16">
          <div>
            <SectionTitle id="open-heading">Built in the open</SectionTitle>
            <div className="mt-6">
              <ButtonLink href={repositoryUrl} variant="outline" external>
                View on GitHub
              </ButtonLink>
            </div>
          </div>
          <div>
            <blockquote className="font-display text-xl font-medium leading-[1.45] tracking-[-0.015em] sm:text-2xl sm:leading-[1.4]">
              <p>{FOUNDER_NOTE_QUOTE}</p>
            </blockquote>
            <figcaption className="mt-7 flex flex-wrap items-center gap-4 font-body text-[0.9375rem]">
              <FounderPhoto />
              <span>
                <span className="block font-medium">{FOUNDER_NAME}</span>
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
                  width={60}
                  height={59}
                />
              </a>
            </figcaption>
          </div>
        </figure>
      </Section>

      <FaqSection items={FAQ_ITEMS} />

      <Finale />
    </main>
  );
}
