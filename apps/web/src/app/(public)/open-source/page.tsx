import { ClosingCta } from "@/components/marketing/closingCta";
import { PageHero } from "@/components/marketing/pageHero";
import {
  ButtonLink,
  CheckList,
  ExternalLink,
  Lead,
  Section,
  SectionTitle,
  SpecList,
} from "@/components/marketing/ui";
import { getGitHubStars } from "@/lib/github";
import { createPageMetadata } from "@/lib/marketingMetadata";
import {
  openSourcePath,
  repositoryUrl,
  selfHostingDocsUrl,
} from "@/lib/marketingPaths";

export const metadata = createPageMetadata({
  title: "Open source and self-hosting",
  description:
    "ConvoForm is open source under Apache 2.0. Read the code, or run conversational AI forms on your own server with Docker Compose, PostgreSQL and your own AI key.",
  path: openSourcePath,
});

function Command({ children }: { children: string }) {
  return (
    <pre
      // biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable code needs keyboard access
      tabIndex={0}
      className="mt-4 overflow-x-auto rounded-xl bg-marketing-night px-5 py-4 font-mono text-[0.875rem] leading-[1.7] text-[#d5dae3]"
    >
      <code>{children}</code>
    </pre>
  );
}

const steps = [
  {
    title: "Get the code",
    body: "You need Git, Docker, and Node.js 22 with Bun for the database migrations.",
    command:
      "git clone https://github.com/growupanand/ConvoForm.git\ncd ConvoForm",
  },
  {
    title: "Add your settings",
    body: "Point it at your PostgreSQL database, add your AI key, and generate the secrets the comments ask for.",
    command: "cp .env.example .env",
  },
  {
    title: "Start it",
    body: "Compose runs the web app, the realtime server and the channels server for Telegram.",
    command: "docker-compose up --build",
  },
] as const;

export default async function OpenSourcePage() {
  const stars = await getGitHubStars();

  return (
    <main className="min-w-0">
      <PageHero
        tone="night"
        title="Read the code. Run it yourself."
        lead="People trust your form with their answers. ConvoForm is open source under Apache 2.0, so you can check what happens to them or keep them on your own server."
        actions={
          <>
            <ButtonLink href={selfHostingDocsUrl} variant="light" external>
              Self-hosting guide
            </ButtonLink>
            <ButtonLink href={repositoryUrl} variant="outlineDark" external>
              {stars ? `GitHub, ${stars} stars` : "View on GitHub"}
            </ButtonLink>
          </>
        }
      />

      <Section labelledBy="run-heading">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-16">
          <div>
            <div className="lg:sticky lg:top-24">
              <SectionTitle id="run-heading">
                Up and running with Docker
              </SectionTitle>
              <Lead className="mt-5">
                These are the main steps. The{" "}
                <ExternalLink href={selfHostingDocsUrl}>
                  full guide
                </ExternalLink>{" "}
                covers migrations, email sign-in and Telegram.
              </Lead>
            </div>
          </div>
          <ol className="grid gap-10">
            {steps.map((step) => (
              <li key={step.title} className="min-w-0">
                <h3 className="font-display text-2xl font-semibold leading-tight">
                  {step.title}
                </h3>
                <p className="mt-2 max-w-[60ch] font-body leading-[1.6] text-marketing-muted">
                  {step.body}
                </p>
                <Command>{step.command}</Command>
              </li>
            ))}
          </ol>
        </div>
      </Section>

      <Section tone="mist" labelledBy="own-heading">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-16">
          <SectionTitle id="own-heading">What stays with you</SectionTitle>
          <SpecList
            items={[
              {
                term: "Your database",
                detail:
                  "Forms, conversations and answers live in your own PostgreSQL.",
              },
              {
                term: "Your AI account",
                detail:
                  "Answers go from your server to the AI provider you choose, under your agreement with them.",
              },
              {
                term: "Your sign-in",
                detail:
                  "Accounts are built in, with email links and optional Google sign-in. There's no outside auth service to pay for.",
              },
              {
                term: "Your files",
                detail:
                  "Uploads need Cloudflare R2 storage under your own account.",
              },
            ]}
          />
        </div>
      </Section>

      <Section labelledBy="know-heading">
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <SectionTitle id="know-heading">Before you commit</SectionTitle>
            <Lead className="mt-5">
              Self-hosting is a real server to look after. Here&apos;s what that
              means in practice.
            </Lead>
          </div>
          <CheckList
            kind="no"
            className="gap-4 text-marketing-muted"
            items={[
              "You run the updates, backups and database migrations.",
              "Production sign-in needs an email account with Resend.",
              "You pay your AI provider for every conversation.",
              "Support happens in public, on GitHub.",
            ]}
          />
        </div>
      </Section>

      <Section tone="mist" labelledBy="help-heading">
        <div className="grid gap-8 lg:grid-cols-2 lg:items-end lg:gap-16">
          <div>
            <SectionTitle id="help-heading">
              Help decide what comes next
            </SectionTitle>
            <p className="mt-5 max-w-[60ch] font-body text-lg leading-[1.6]">
              Found a bug, or missing something you need? Open an issue. Pull
              requests are welcome too.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row lg:justify-end">
            <ButtonLink
              href={`${repositoryUrl}/issues`}
              variant="primary"
              external
            >
              Open an issue
            </ButtonLink>
            <ButtonLink
              href={`${repositoryUrl}/blob/main/CONTRIBUTING.md`}
              variant="outline"
              external
            >
              Contributing guide
            </ButtonLink>
          </div>
        </div>
      </Section>

      <ClosingCta question="Rather not run a server?" />
    </main>
  );
}
