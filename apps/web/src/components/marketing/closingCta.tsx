import { Companion } from "@/components/common/companion/companion";
import { demoPath } from "@/lib/marketingPaths";
import type { ReactNode } from "react";
import { ButtonLink, RegisterButton, Section, SectionTitle } from "./ui";

/** The last band of every page but the landing page, which has its `Finale`. */
export function ClosingCta({
  question,
  registerLabel = "Create a free form",
  note = "Free while ConvoForm is in beta. No credit card.",
  secondary,
}: {
  question: string;
  registerLabel?: string;
  note?: ReactNode;
  secondary?: { label: string; href: string };
}) {
  const second = secondary ?? { label: "Try a sample form", href: demoPath };

  return (
    <Section
      tone="night"
      labelledBy="closing-heading"
      containerClassName="grid gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-16"
    >
      <div>
        <Companion onDark size={60} mood="happy" />
        <SectionTitle
          id="closing-heading"
          className="mt-6 max-w-[18ch] text-[clamp(2rem,4.2vw,3.25rem)] leading-[1.06]"
        >
          {question}
        </SectionTitle>
      </div>
      <div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <RegisterButton variant="light">{registerLabel}</RegisterButton>
          <ButtonLink href={second.href} variant="outlineDark">
            {second.label}
          </ButtonLink>
        </div>
        <p className="mt-4 font-body text-sm text-white/65">{note}</p>
      </div>
    </Section>
  );
}
