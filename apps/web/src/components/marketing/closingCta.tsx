import { demoPath } from "@/lib/marketingPaths";
import type { ReactNode } from "react";
import { Bubble, ButtonLink, Container, RegisterButton } from "./ui";

/**
 * Every page ends as a conversation does: the form asks, the visitor answers
 * with the button.
 */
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
    <section
      aria-labelledby="closing-heading"
      data-tone="dark"
      className="bg-marketing-blue-600 py-16 text-white sm:py-24"
    >
      <Container>
        <Bubble
          voice="form"
          onDark
          className="max-w-[min(100%,46rem)] rounded-[2rem] rounded-bl-lg px-6 py-5 sm:px-10 sm:py-8"
        >
          <h2
            id="closing-heading"
            className="font-display text-[clamp(2rem,5vw,3.75rem)] font-bold leading-none tracking-[-0.022em]"
          >
            {question}
          </h2>
        </Bubble>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-end">
          <ButtonLink href={second.href} variant="outlineDark">
            {second.label}
          </ButtonLink>
          <RegisterButton variant="answer">{registerLabel}</RegisterButton>
        </div>
        <p className="mt-5 font-body text-sm text-white sm:text-right">
          {note}
        </p>
      </Container>
    </section>
  );
}
