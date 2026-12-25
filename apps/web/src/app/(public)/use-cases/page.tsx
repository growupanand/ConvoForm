import { ClosingCta } from "@/components/marketing/closingCta";
import { PageHero } from "@/components/marketing/pageHero";
import {
  ArrowLink,
  Bubble,
  Container,
  ExternalLink,
  RegisterButton,
} from "@/components/marketing/ui";
import { createPageMetadata } from "@/lib/marketingMetadata";
import {
  customerFeedbackUseCasePath,
  jobApplicationUseCasePath,
  leadCaptureUseCasePath,
  repositoryUrl,
  studyAbroadUseCasePath,
  useCasesPath,
} from "@/lib/marketingPaths";
import { cn } from "@/lib/utils";

export const metadata = createPageMetadata({
  title: "Use Cases",
  description:
    "See how teams can use ConvoForm to collect the details they need before the first call: leads, customer feedback, job applications and study-abroad intake.",
  path: useCasesPath,
});

const useCases = [
  {
    title: "Lead capture",
    body: "Scope, budget and timing from someone who only wrote “need a quote”.",
    href: leadCaptureUseCasePath,
    linkLabel: "See the lead capture use case",
    typed: "asap",
    saved: "Before 15 March 2027",
    tone: "bg-marketing-sky",
  },
  {
    title: "Customer feedback",
    body: "The reason behind the rating, asked while people still remember it.",
    href: customerFeedbackUseCasePath,
    linkLabel: "See the customer feedback use case",
    typed: "it was ok",
    saved: "Waited 25 minutes for food",
    tone: "bg-marketing-paper",
  },
  {
    title: "Job applications",
    body: "Experience, CTC, notice period and location before the first call, in units you can compare.",
    href: jobApplicationUseCasePath,
    linkLabel: "See the job application use case",
    typed: "6",
    saved: "₹6 LPA current, ₹8 LPA expected",
    tone: "bg-marketing-sky",
  },
  {
    title: "Study-abroad intake",
    body: "Destination, course, intake, marks, budget and tests before the first counselling session.",
    href: studyAbroadUseCasePath,
    linkLabel: "See the study-abroad use case",
    typed: "20",
    saved: "₹20 lakh per year, tuition + living",
    tone: "bg-marketing-paper",
  },
] as const;

export default function UseCasesPage() {
  return (
    <main className="min-w-0">
      <PageHero
        title="Start with the work you already do"
        lead="Pick the job closest to yours. Each one shows the questions to ask, the answers that need a second question, and the record you end up with."
        actions={<RegisterButton variant="answer" />}
      />

      {useCases.map((item) => (
        <section
          key={item.href}
          aria-label={item.title}
          className={cn("py-14 sm:py-20", item.tone)}
        >
          <Container className="grid items-center gap-8 lg:grid-cols-2 lg:gap-16">
            <div>
              <h2 className="font-display text-[clamp(2.25rem,5vw,4rem)] font-bold leading-none tracking-[-0.022em]">
                {item.title}
              </h2>
              <p className="mt-4 max-w-[48ch] font-body text-lg leading-[1.55] text-marketing-muted">
                {item.body}
              </p>
              <ArrowLink href={item.href} className="mt-6">
                {item.linkLabel}
              </ArrowLink>
            </div>
            <div className="grid gap-3">
              <Bubble voice="person" className="px-6 py-4 text-lg sm:text-xl">
                {item.typed}
              </Bubble>
              <p className="border-l-4 border-marketing-answer py-2 pl-5 font-body">
                <span className="block text-sm text-marketing-text">
                  Saved after one follow-up
                </span>
                <span className="mt-1 block font-display text-3xl font-bold leading-tight sm:text-4xl">
                  {item.saved}
                </span>
              </p>
            </div>
          </Container>
        </section>
      ))}

      <section className="border-t border-marketing-hair-soft bg-marketing-paper py-12">
        <Container>
          <p className="font-body text-lg text-marketing-muted">
            Examples use illustrative data. Have a workflow that would fit?{" "}
            <ExternalLink
              href={`${repositoryUrl}/issues/new?template=feature_request.yml`}
            >
              Suggest a use case
            </ExternalLink>
          </p>
        </Container>
      </section>

      <ClosingCta question="What do you keep asking twice?" />
    </main>
  );
}
