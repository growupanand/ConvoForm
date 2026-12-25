import { JsonLd } from "@/components/common/jsonLd";
import { ClosingCta } from "@/components/marketing/closingCta";
import {
  ArrowLink,
  Breadcrumb,
  ButtonLink,
  CheckList,
  Container,
  Exchange,
  type ExchangeMessage,
  ExternalLink,
  PageTitle,
} from "@/components/marketing/ui";
import { articlesPath, demoPath, siteUrl } from "@/lib/marketingPaths";
import type { Metadata } from "next";
import type { ReactNode } from "react";

type Titled = { title: string; body: string };
type ProseSection = { heading: string; paragraphs: ReadonlyArray<string> };

export type ArticleMeta = {
  path: string;
  title: string;
  headline: string;
  description: string;
  publishedAt: string;
  publishedLabel: string;
  readingTime: string;
  author: { name: string; role: string; url: string };
  keywords: ReadonlyArray<string>;
  links: { useCase: string; docs: string; formCreationDocs: string };
};

export type ArticleContent = {
  article: ArticleMeta;
  example: {
    fields: ReadonlyArray<{ name: string; ask: string; example: string }>;
    exchange: {
      messages: ReadonlyArray<ExchangeMessage>;
      field: string;
      saved: string;
    };
    typed: string;
  };
  introduction: {
    lead: string;
    paragraphs: ReadonlyArray<string>;
    glance: ReadonlyArray<string>;
  };
  branchingSection: ProseSection & { pullQuote: string };
  followUpSection: ProseSection & { pullQuote: string };
  exampleSection: ProseSection & {
    sceneCaption: string;
    sceneNote: string;
    callout: { label: string; body: string };
  };
  notSection: ProseSection & { items: ReadonlyArray<Titled> };
  limitationsSection: ProseSection & { items: ReadonlyArray<Titled> };
  chooseSection: ProseSection & {
    branching: { title: string; items: ReadonlyArray<string> };
    followUp: { title: string; items: ReadonlyArray<string> };
    closing: string;
  };
  cta: {
    heading: string;
    body: string;
    primaryLabel: string;
    secondaryLabel: string;
    docsLabel: string;
  };
};

export function createArticleMetadata(article: ArticleMeta): Metadata {
  return {
    title: article.title,
    description: article.description,
    keywords: [...article.keywords],
    authors: [{ name: article.author.name, url: article.author.url }],
    alternates: { canonical: article.path },
    twitter: {
      card: "summary_large_image",
      title: article.title,
      description: article.description,
    },
    openGraph: {
      type: "article",
      title: article.title,
      description: article.description,
      url: article.path,
      siteName: "ConvoForm",
      publishedTime: article.publishedAt,
      authors: [article.author.url],
    },
  };
}

function createArticleJsonLd(article: ArticleMeta) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.headline,
    alternativeHeadline: article.title,
    description: article.description,
    datePublished: article.publishedAt,
    dateModified: article.publishedAt,
    author: {
      "@type": "Person",
      name: article.author.name,
      url: article.author.url,
    },
    publisher: { "@type": "Organization", name: "ConvoForm", url: siteUrl },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": `${siteUrl}${article.path}`,
    },
  };
}

const proseClass =
  "font-body text-[1.0625rem] leading-[1.75] text-marketing-muted sm:text-lg sm:leading-[1.75]";

function Prose({ paragraphs }: { paragraphs: ReadonlyArray<string> }) {
  return (
    <>
      {paragraphs.map((paragraph) => (
        <p key={paragraph} className={`${proseClass} mt-5`}>
          {paragraph}
        </p>
      ))}
    </>
  );
}

function ArticleSection({
  id,
  heading,
  children,
}: { id: string; heading: string; children: ReactNode }) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="mt-16 scroll-mt-24"
    >
      <h2
        id={`${id}-heading`}
        className="font-display text-[clamp(1.875rem,3.4vw,2.75rem)] font-bold leading-[1.05] tracking-[-0.018em]"
      >
        {heading}
      </h2>
      {children}
    </section>
  );
}

function PullQuote({ children }: { children: ReactNode }) {
  return (
    <blockquote className="my-10 rounded-[2rem] rounded-br-lg bg-marketing-answer px-7 py-7 font-display text-[1.75rem] font-semibold leading-[1.12] sm:ml-auto sm:max-w-[34rem] sm:px-9 sm:text-4xl">
      {children}
    </blockquote>
  );
}

function PointList({ items }: { items: ReadonlyArray<Titled> }) {
  return (
    <dl className="mt-8 border-t border-marketing-hair">
      {items.map((item) => (
        <div key={item.title} className="border-b border-marketing-hair py-5">
          <dt className="font-display text-2xl font-semibold leading-tight">
            {item.title}
          </dt>
          <dd className="mt-2 font-body leading-[1.65] text-marketing-muted">
            {item.body}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function ArticlePage({
  content,
  breadcrumb,
  closing,
  related,
}: {
  content: ArticleContent;
  breadcrumb: string;
  closing: string;
  related: { heading: string; body: string; label: string; href: string };
}) {
  const {
    article,
    example,
    introduction,
    branchingSection,
    followUpSection,
    exampleSection,
    notSection,
    limitationsSection,
    chooseSection,
    cta,
  } = content;

  return (
    <main className="min-w-0">
      <JsonLd data={createArticleJsonLd(article)} />

      <article>
        <header className="bg-marketing-sky py-12 sm:py-16 lg:py-20">
          <Container className="max-w-[56rem]">
            <Breadcrumb
              items={[
                { label: "Articles", href: articlesPath },
                { label: breadcrumb },
              ]}
              className="mb-6"
            />
            <PageTitle>{article.headline}</PageTitle>
            <p className="mt-6 max-w-[42rem] font-body text-lg leading-[1.6] text-marketing-muted sm:text-xl">
              {article.description}
            </p>
            <p className="mt-7 font-body text-[0.9375rem] text-marketing-text">
              By{" "}
              <ExternalLink href={article.author.url}>
                {article.author.name}
              </ExternalLink>
              , {article.author.role}. Published{" "}
              <time dateTime={article.publishedAt}>
                {article.publishedLabel}
              </time>
              , {article.readingTime}.
            </p>
          </Container>
        </header>

        <div className="mx-auto w-full max-w-[46rem] px-5 py-14 sm:px-8 sm:py-20">
          <p className="font-display text-2xl font-medium leading-[1.25] sm:text-[2rem]">
            {introduction.lead}
          </p>
          <Prose paragraphs={introduction.paragraphs} />
          <CheckList items={introduction.glance} className="mt-8 text-lg" />

          <ArticleSection
            id="scripted-branching"
            heading={branchingSection.heading}
          >
            <Prose paragraphs={branchingSection.paragraphs} />
            <PullQuote>{branchingSection.pullQuote}</PullQuote>
          </ArticleSection>

          <ArticleSection id="ai-follow-ups" heading={followUpSection.heading}>
            <Prose paragraphs={followUpSection.paragraphs} />
            <p className={`${proseClass} mt-5`}>
              The{" "}
              <ExternalLink href={article.links.formCreationDocs}>
                form-creation docs
              </ExternalLink>{" "}
              cover how to write a field description.
            </p>
            <PullQuote>{followUpSection.pullQuote}</PullQuote>
          </ArticleSection>

          <ArticleSection id="real-example" heading={exampleSection.heading}>
            <Prose paragraphs={exampleSection.paragraphs} />
            <dl className="mt-8 overflow-hidden rounded-2xl border border-marketing-hair">
              {example.fields.map((field) => (
                <div
                  key={field.name}
                  className="grid gap-x-6 gap-y-1 border-b border-marketing-hair-soft px-5 py-4 font-body last:border-b-0 sm:grid-cols-[8.5rem_minmax(0,1fr)]"
                >
                  <dt className="font-semibold">{field.name}</dt>
                  <dd className="text-marketing-muted">
                    {field.ask}
                    <span className="block text-[0.9375rem]">
                      <span className="text-marketing-text">Example: </span>
                      <span className="font-medium text-marketing-ink">
                        {field.example}
                      </span>
                    </span>
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-8 rounded-3xl bg-marketing-sky p-4 sm:p-6">
              <p className="px-2 pb-4 font-body sm:px-3">
                A regular form saves{" "}
                <strong className="font-semibold">“{example.typed}”</strong>.
                Here&apos;s what a follow-up does with it:
              </p>
              <Exchange {...example.exchange} />
            </div>
            <Prose
              paragraphs={[
                exampleSection.sceneCaption,
                exampleSection.sceneNote,
                exampleSection.callout.body,
              ]}
            />
          </ArticleSection>

          <ArticleSection id="scope" heading={notSection.heading}>
            <Prose paragraphs={notSection.paragraphs} />
            <PointList items={notSection.items} />
          </ArticleSection>

          <ArticleSection id="limitations" heading={limitationsSection.heading}>
            <Prose paragraphs={limitationsSection.paragraphs} />
            <PointList items={limitationsSection.items} />
          </ArticleSection>

          <ArticleSection id="choosing" heading={chooseSection.heading}>
            <Prose paragraphs={chooseSection.paragraphs} />
            <div className="mt-8 grid gap-8 sm:grid-cols-2">
              {[chooseSection.branching, chooseSection.followUp].map(
                (option) => (
                  <div key={option.title}>
                    <h3 className="font-display text-2xl font-semibold leading-tight">
                      {option.title}
                    </h3>
                    <CheckList
                      items={option.items}
                      className="mt-4 text-marketing-muted"
                    />
                  </div>
                ),
              )}
            </div>
            <Prose paragraphs={[chooseSection.closing]} />
          </ArticleSection>

          <ArticleSection id="try-it" heading={cta.heading}>
            <Prose paragraphs={[cta.body]} />
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <ButtonLink href={article.links.useCase}>
                {cta.primaryLabel}
              </ButtonLink>
              <ButtonLink href={demoPath} variant="outline">
                {cta.secondaryLabel}
              </ButtonLink>
            </div>
            <p className="mt-5 font-body text-marketing-muted">
              Or read the{" "}
              <ExternalLink href={article.links.docs}>
                {cta.docsLabel}
              </ExternalLink>
              .
            </p>
          </ArticleSection>

          <ArticleSection id="related-reading" heading={related.heading}>
            <Prose paragraphs={[related.body]} />
            <ArrowLink href={related.href} className="mt-5">
              {related.label}
            </ArrowLink>
          </ArticleSection>
        </div>
      </article>

      <ClosingCta question={closing} />
    </main>
  );
}
