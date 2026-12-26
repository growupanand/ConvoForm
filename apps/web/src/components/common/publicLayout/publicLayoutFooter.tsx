import { BrandLogo } from "@/components/common/brandLogo";
import {
  articlesPath,
  changelogPath,
  customerFeedbackUseCasePath,
  demoPath,
  docsUrl,
  featurePages,
  featuresPath,
  jobApplicationUseCasePath,
  leadCaptureUseCasePath,
  openSourcePath,
  pricingPath,
  repositoryUrl,
  selfHostingDocsUrl,
  studyAbroadUseCasePath,
  typeformComparePath,
  useCasesPath,
} from "@/lib/marketingPaths";
import { cn } from "@/lib/utils";
import Link from "next/link";

type FooterLink = { label: string; href: string };

const columns: ReadonlyArray<{ title: string; links: FooterLink[] }> = [
  {
    title: "Product",
    links: [
      { label: "All features", href: featuresPath },
      ...featurePages.map(({ label, href }) => ({ label, href })),
      { label: "Pricing", href: pricingPath },
      { label: "Sample form", href: demoPath },
    ],
  },
  {
    title: "Solutions",
    links: [
      { label: "Use cases", href: useCasesPath },
      { label: "Lead capture", href: leadCaptureUseCasePath },
      { label: "Customer feedback", href: customerFeedbackUseCasePath },
      { label: "Job applications", href: jobApplicationUseCasePath },
      { label: "Study abroad", href: studyAbroadUseCasePath },
      { label: "Compare", href: typeformComparePath },
    ],
  },
  {
    title: "Learn",
    links: [
      { label: "Articles", href: articlesPath },
      { label: "Changelog", href: changelogPath },
      { label: "Documentation", href: docsUrl },
      { label: "Self-hosting guide", href: selfHostingDocsUrl },
    ],
  },
  {
    title: "Project",
    links: [
      { label: "Open source", href: openSourcePath },
      { label: "GitHub", href: repositoryUrl },
      { label: "Email", href: "mailto:contact@convoform.com" },
      { label: "Privacy", href: "/privacy" },
      { label: "Terms", href: "/terms" },
    ],
  },
];

const linkClass =
  "inline-flex min-h-9 items-center rounded-sm font-body text-[0.9375rem] text-marketing-muted transition-colors duration-150 hover:text-marketing-ink hover:underline hover:underline-offset-4";

function FooterNavLink({ link }: { link: FooterLink }) {
  if (link.href.startsWith("http")) {
    return (
      <a
        href={link.href}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className={linkClass}
      >
        {link.label}
      </a>
    );
  }

  return (
    <Link href={link.href} className={linkClass}>
      {link.label}
    </Link>
  );
}

export function PublicLayoutFooter({ className }: { className?: string }) {
  return (
    <footer
      className={cn(
        "border-t border-marketing-hair-soft bg-marketing-paper",
        className,
      )}
    >
      <div className="mx-auto w-full max-w-[1240px] px-5 pb-10 pt-14 sm:px-8 lg:px-12">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,3fr)_minmax(0,9fr)]">
          <div>
            <BrandLogo variant="lockup" size={28} href="/" />
            <p className="mt-3 font-body text-marketing-muted">
              Forms that talk back.
            </p>
          </div>

          <nav
            aria-label="Footer"
            className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-4"
          >
            {columns.map((column) => (
              <div key={column.title}>
                <h2 className="font-display text-[0.9375rem] font-semibold leading-tight text-marketing-ink">
                  {column.title}
                </h2>
                <ul className="mt-2">
                  {column.links.map((link) => (
                    <li key={link.href}>
                      <FooterNavLink link={link} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-12 flex flex-col gap-2 border-t border-marketing-hair-soft pt-6 font-body text-sm text-marketing-text sm:flex-row sm:justify-between">
          <a
            href="https://github.com/growupanand"
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="inline-flex min-h-8 items-center rounded-sm hover:text-marketing-ink"
          >
            Made by Utkarsh Anand
          </a>
          <a
            href={`${repositoryUrl}/blob/main/LICENSE`}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="inline-flex min-h-8 items-center rounded-sm hover:text-marketing-ink"
          >
            Open source under Apache 2.0
          </a>
        </div>
      </div>
    </footer>
  );
}
