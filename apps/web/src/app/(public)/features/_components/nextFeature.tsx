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
    <nav aria-label="Next feature" className="bg-marketing-answer">
      <Link
        href={next.href}
        className="group block py-10 text-marketing-ink sm:py-12"
      >
        <Container className="flex items-center justify-between gap-6">
          <span>
            <span className="block font-body text-base">Next</span>
            <span className="block font-display text-4xl font-bold leading-none tracking-[-0.02em] sm:text-5xl">
              {next.label}
            </span>
            <span className="mt-2 block font-body">{next.description}</span>
          </span>
          <ArrowRight
            aria-hidden="true"
            className="size-9 shrink-0 transition-transform duration-200 group-hover:translate-x-2 motion-reduce:transition-none"
          />
        </Container>
      </Link>
    </nav>
  );
}
