"use client";

import { cn } from "@/lib/utils";
import { type KeyboardEvent, useId, useRef, useState } from "react";
import { Bubble } from "../ui";

const scenarios = [
  {
    id: "budget",
    tab: "A budget",
    question: "What budget do you have in mind for your studies?",
    typed: "20",
    problem: "Twenty what? Somebody has to call and ask.",
    followUp:
      "Thanks! Is that in INR, and does 20 cover tuition only or living costs too?",
    reply: "20 lakh INR a year, incl. living",
    saved: "₹20 lakh per year, tuition + living",
  },
  {
    id: "salary",
    tab: "A salary",
    question: "What's your current CTC, and what are you expecting?",
    typed: "6",
    problem: "Current or expected? The recruiter finds out on the call.",
    followUp: "Is ₹6 LPA your current CTC, or what you're expecting?",
    reply: "current. expecting 8",
    saved: "₹6 LPA current, ₹8 LPA expected",
  },
  {
    id: "feedback",
    tab: "A complaint",
    question: "How was your visit, and what should we fix first?",
    typed: "it was ok",
    problem: "Polite, and no use to the person who runs the kitchen.",
    followUp: "Glad it was ok. What would have made it better?",
    reply: "the wait. 25 min for a dosa",
    saved: "Visit was fine; waited 25 minutes for food",
  },
] as const;

/** Pick an unclear answer and compare what each kind of form ends up saving. */
export function AnswerLab() {
  const [active, setActive] = useState(0);
  const baseId = useId();
  const tabsRef = useRef<HTMLDivElement>(null);
  const scenario = scenarios[active] ?? scenarios[0];

  const onKeyDown = (event: KeyboardEvent) => {
    const move =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!move) return;
    event.preventDefault();
    const next = (active + move + scenarios.length) % scenarios.length;
    setActive(next);
    tabsRef.current
      ?.querySelectorAll<HTMLButtonElement>("[role=tab]")
      [next]?.focus();
  };

  return (
    <div>
      <div
        ref={tabsRef}
        role="tablist"
        aria-label="Pick an unclear answer"
        onKeyDown={onKeyDown}
        className="flex flex-wrap gap-2"
      >
        {scenarios.map((item, index) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`${baseId}-tab-${item.id}`}
            aria-selected={index === active}
            aria-controls={`${baseId}-panel`}
            tabIndex={index === active ? 0 : -1}
            onClick={() => setActive(index)}
            className={cn(
              "min-h-11 rounded-full px-5 font-body text-base font-semibold transition-colors duration-150",
              index === active
                ? "bg-marketing-ink text-white"
                : "bg-marketing-paper text-marketing-ink hover:bg-marketing-blue-100",
            )}
          >
            {item.tab}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id={`${baseId}-panel`}
        aria-labelledby={`${baseId}-tab-${scenario.id}`}
        className="mt-6 grid overflow-hidden rounded-3xl bg-marketing-paper lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
      >
        <div className="flex flex-col p-6 sm:p-9">
          <h3 className="font-display text-2xl font-semibold leading-tight">
            A regular form
          </h3>
          <p className="mt-6 font-body text-sm text-marketing-muted">
            {scenario.question}
          </p>
          <p className="mt-2 rounded-lg border border-marketing-hair px-4 py-3 font-body text-base">
            {scenario.typed}
          </p>
          <div className="mt-8 lg:mt-auto lg:pt-10">
            <p className="font-body text-sm text-marketing-text">Saves</p>
            <p className="mt-1 font-display text-3xl font-bold leading-tight">
              {scenario.typed}
            </p>
            <p className="mt-3 max-w-[34ch] font-body text-[0.9375rem] leading-normal text-marketing-muted">
              {scenario.problem}
            </p>
          </div>
        </div>

        <div className="flex flex-col border-t border-marketing-hair-soft p-6 sm:p-9 lg:border-l lg:border-t-0">
          <h3 className="font-display text-2xl font-semibold leading-tight">
            ConvoForm
          </h3>
          <div
            key={scenario.id}
            className="mt-6 grid gap-2.5 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-300"
          >
            <Bubble voice="form">{scenario.question}</Bubble>
            <Bubble voice="person">{scenario.typed}</Bubble>
            <Bubble voice="form" followUp>
              {scenario.followUp}
            </Bubble>
            <Bubble voice="person">{scenario.reply}</Bubble>
          </div>
          <div className="mt-8 lg:mt-auto lg:pt-10">
            <p className="font-body text-sm text-marketing-text">Saves</p>
            <p className="mt-1 font-display text-3xl font-bold leading-tight">
              <mark className="box-decoration-clone rounded-md bg-marketing-answer px-2 text-marketing-ink">
                {scenario.saved}
              </mark>
            </p>
          </div>
        </div>
      </div>
      <p className="mt-3 font-body text-sm text-marketing-text">
        Illustrative examples. The AI writes each follow-up, so the wording
        changes from one conversation to the next.
      </p>
    </div>
  );
}
