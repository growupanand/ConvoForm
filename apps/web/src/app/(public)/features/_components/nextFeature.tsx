import { Container } from "@/components/marketing/ui";
import { featurePages } from "@/lib/marketingPaths";
import { ArrowRight } from "lucide-react";
import Link from "next/link";

/** Hands the reader to the next feature page, looping at the end. */
export function NextFeature({ current }: { current: string }) {
  const index = featurePages.findIndex((page) => page.href === current);
  const next = featurePages[(index + 1) % featurePages.length];
  if (!next) return null;

  return (
    <nav
      aria-label="Next feature"
      className="border-t border-marketing-hair bg-marketing-paper"
    >
      <Link
        href={next.href}
        className="group block text-marketing-ink transition-colors duration-150 hover:bg-marketing-mist"
      >
        <Container
          rails
          className="flex items-center justify-between gap-6 py-9 sm:py-10"
        >
          <span>
            <span className="block font-body text-sm text-marketing-text">
              Next
            </span>
            <span className="mt-1 block font-display text-2xl font-semibold leading-tight tracking-[-0.03em] sm:text-3xl">
              {next.label}
            </span>
            <span className="mt-1 block font-body text-[0.9375rem] text-marketing-muted">
              {next.description}
            </span>
          </span>
          <ArrowRight
            aria-hidden="true"
            className="size-6 shrink-0 transition-transform duration-200 group-hover:translate-x-2 motion-reduce:transition-none"
          />
        </Container>
      </Link>
    </nav>
  );
}
