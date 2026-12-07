import Link from "next/link";

import { BrandLogo } from "@/components/common/brandLogo";
import {
  articlesPath,
  typeformComparePath,
  useCasesPath,
} from "@/lib/marketingPaths";
import { cn } from "@/lib/utils";

type FooterLink = {
  label: string;
  href: string;
  external?: boolean;
};

/**
 * Three columns of three links from 768px up. The order is intentional:
 * explore, resources, company. Below that, the links wrap as one compact nav.
 */
const footerLinks: ReadonlyArray<FooterLink> = [
  { label: "Use cases", href: useCasesPath },
  { label: "Compare", href: typeformComparePath },
  { label: "Articles", href: articlesPath },
  {
    label: "Documentation",
    href: "https://docs.convoform.com",
    external: true,
  },
  { label: "Changelog", href: "/changelog" },
  {
    label: "GitHub",
    href: "https://github.com/growupanand/ConvoForm",
    external: true,
  },
  { label: "Email", href: "mailto:contact@convoform.com" },
  { label: "Privacy", href: "/privacy" },
  { label: "Terms", href: "/terms" },
];

const footerLinkClass =
  "inline-flex min-h-8 items-center rounded-sm py-1.5 text-sm leading-[1.4] text-marketing-muted transition-colors duration-200 hover:text-marketing-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marketing-blue-600";

function FooterNavLink({ link }: { link: FooterLink }) {
  if (link.external) {
    return (
      <a
        href={link.href}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className={footerLinkClass}
      >
        {link.label}
      </a>
    );
  }

  return (
    <Link href={link.href} className={footerLinkClass}>
      {link.label}
    </Link>
  );
}

export function PublicLayoutFooter({ className }: { className?: string }) {
  return (
    <footer
      className={cn("mt-6 border-t-[1.25px] border-marketing-hair", className)}
    >
      <div className="mx-auto grid w-full max-w-[1160px] grid-cols-1 gap-6 px-4 pb-6 pt-8 min-[768px]:grid-cols-[240px_minmax(0,1fr)] min-[768px]:items-start min-[768px]:gap-12 min-[768px]:px-6 min-[768px]:pb-8 min-[768px]:pt-10">
        <div className="flex flex-col items-center text-center min-[768px]:items-start min-[768px]:text-left">
          <BrandLogo
            variant="lockup"
            size={24}
            href="/"
            className="rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marketing-blue-600"
          />
          <p className="mt-3 max-w-[260px] font-body text-[14px] leading-[1.55] text-marketing-muted">
            Forms that talk back.
          </p>
        </div>

        <nav
          aria-label="Footer"
          className="mx-auto flex max-w-[620px] flex-wrap items-center justify-center gap-x-6 gap-y-1 min-[768px]:mx-0 min-[768px]:grid min-[768px]:max-w-none min-[768px]:grid-flow-col min-[768px]:grid-cols-3 min-[768px]:grid-rows-3 min-[768px]:justify-items-start min-[768px]:gap-x-8 min-[768px]:gap-y-1"
        >
          {footerLinks.map((link) => (
            <FooterNavLink key={link.label} link={link} />
          ))}
        </nav>
      </div>

      <div className="mx-auto flex w-full max-w-[1160px] flex-col items-center gap-2 border-t border-marketing-hair-soft px-4 pb-8 pt-4 text-center min-[768px]:flex-row min-[768px]:justify-between min-[768px]:px-6 min-[768px]:pb-10 min-[768px]:pt-4 min-[768px]:text-left">
        <Link
          href="https://github.com/growupanand"
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="inline-flex min-h-7 items-center rounded-sm font-mono text-xs leading-[1.4] text-marketing-text transition-colors duration-200 hover:text-marketing-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marketing-blue-600"
        >
          Made by Utkarsh Anand
        </Link>

        <a
          href="https://github.com/growupanand/ConvoForm/blob/main/LICENSE"
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="inline-flex min-h-7 items-center rounded-sm font-mono text-xs leading-[1.4] text-marketing-label underline decoration-marketing-hair decoration-dotted underline-offset-4 transition-colors duration-200 hover:text-marketing-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marketing-blue-600"
        >
          Open source (Apache 2.0)
        </a>
      </div>
    </footer>
  );
}
