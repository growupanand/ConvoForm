import { ClosingCta } from "@/components/marketing/closingCta";
import { PageHero } from "@/components/marketing/pageHero";
import { ArrowLink, Container } from "@/components/marketing/ui";
import { createPageMetadata } from "@/lib/marketingMetadata";
import {
  articlesPath,
  jobApplicationArticlePath,
  studyAbroadArticlePath,
  useCasesPath,
} from "@/lib/marketingPaths";
import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { article as jobApplicationArticle } from "./job-application-conversational-screening/content";
import { article as studyAbroadArticle } from "./study-abroad-conversational-intake/content";

export const metadata = createPageMetadata({
  title: "Articles",
  description:
    "Articles on conversational forms, AI follow-ups and real intake workflows, with worked examples and honest limits.",
  path: articlesPath,
});

const articles = [
  {
    ...studyAbroadArticle,
    href: studyAbroadArticlePath,
    linkLabel: "Read the study-abroad article",
  },
  {
    ...jobApplicationArticle,
    href: jobApplicationArticlePath,
    linkLabel: "Read the job-application article",
  },
] as const;

export default function ArticlesPage() {
  return (
    <main className="min-w-0">
      <PageHero
        tone="sky"
        title="Notes on forms that talk back"
        lead="Each article follows one unclear answer: what a scripted form does with it, what a follow-up adds, and where the limits are."
      />

      <section
        aria-label="Articles"
        className="bg-marketing-paper py-6 sm:py-10"
      >
        <Container>
          <ul>
            {articles.map((article) => (
              <li
                key={article.href}
                className="border-b border-marketing-hair last:border-b-0"
              >
                <Link
                  href={article.href}
                  className="group grid gap-x-16 gap-y-5 py-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:py-16"
                >
                  <h2 className="font-display text-[clamp(2.125rem,4.6vw,3.75rem)] font-bold leading-[0.98] tracking-[-0.022em] transition-colors duration-150 group-hover:text-marketing-blue-700">
                    {article.headline}
                  </h2>
                  <div className="font-body">
                    <p className="text-lg leading-[1.6] text-marketing-muted">
                      {article.description}
                    </p>
                    <p className="mt-4 text-[0.9375rem] text-marketing-text">
                      <time dateTime={article.publishedAt}>
                        {article.publishedLabel}
                      </time>
                      , {article.readingTime}
                    </p>
                    <span className="mt-5 inline-flex items-center gap-1.5 font-semibold text-marketing-blue-700">
                      {article.linkLabel}
                      <ArrowRight
                        aria-hidden="true"
                        className="size-4 transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none"
                      />
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <p className="border-t border-marketing-hair py-10">
            <ArrowLink href={useCasesPath}>
              Prefer a walkthrough? See the use cases
            </ArrowLink>
          </p>
        </Container>
      </section>

      <ClosingCta question="Got a question people answer badly?" />
    </main>
  );
}
