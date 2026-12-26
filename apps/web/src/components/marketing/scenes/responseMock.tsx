"use client";

import "../scenes.css";
import {
  Companion,
  type CompanionMood,
} from "@/components/common/companion/companion";
import { cn } from "@/lib/utils";
import {
  Check,
  Globe,
  ListChecks,
  Play,
  Sparkles,
  Timer,
  Webhook,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { logTried } from "../visitLog";

const parts: ReadonlyArray<{
  id: string;
  name: string;
  text: string;
  mood?: CompanionMood;
}> = [
  {
    id: "summary",
    name: "Summary",
    text: "Two sentences on who this is and what they want, plus anything they asked you.",
    mood: "happy",
  },
  {
    id: "answers",
    name: "Collected information",
    text: "One clean value for every field, ready to copy or export.",
  },
  {
    id: "chat",
    name: "Whole chat",
    text: "Every word, so you can check what they really said.",
    mood: "talking",
  },
  {
    id: "journey",
    name: "Journey",
    text: "When they started and finished, and whether your webhook arrived.",
  },
  {
    id: "tracking",
    name: "Tracking data",
    text: "Which campaign, page and person sent them to your form.",
  },
];

const answers = [
  ["Full name", "Priya Nair"],
  ["Work email", "priya@example.com"],
  ["Company", "Lakeview Clinics"],
  ["Team size", "120"],
  ["Current tool", "Paper forms, Google Forms"],
  ["Project details", "Patient intake at six clinics, in Hindi and English"],
  ["Yearly budget", "₹20 lakh"],
  ["Go live", "1 March 2027"],
  ["Decision maker", "Dr Anil Rao, operations"],
] as const;

const chat: ReadonlyArray<{ ask: string; answer: string; followUp?: boolean }> =
  [
    { ask: "Hi! Who am I speaking with?", answer: "Priya Nair" },
    {
      ask: "Nice to meet you, Priya. What email should we reply to?",
      answer: "priya@example.com",
    },
    { ask: "Which company is this for?", answer: "Lakeview Clinics" },
    {
      ask: "What would you like to use the forms for?",
      answer:
        "patient intake. we have six clinics and half the patients prefer Hindi",
    },
    { ask: "How are you collecting this today?", answer: "paper mostly" },
    {
      ask: "Is it paper at all six clinics, or something else at a few?",
      answer: "two of them use google forms",
      followUp: true,
    },
    { ask: "How many people will use it?", answer: "about 120 staff" },
    {
      ask: "Do you have a budget in mind?",
      answer: "around 20. do you sign a data agreement?",
    },
    {
      ask: "I'll pass that question on. Is it ₹20 lakh a year, or for the whole project?",
      answer: "a year",
      followUp: true,
    },
    { ask: "When would you like to go live?", answer: "march" },
    {
      ask: "Would the first week of March work?",
      answer: "yes, the 1st",
      followUp: true,
    },
    {
      ask: "Last one. Who makes the final decision?",
      answer: "Dr Anil Rao, he heads operations",
    },
  ];

const journey = [
  { icon: Play, name: "Started", detail: "10:02 am" },
  { icon: ListChecks, name: "Answered", detail: "9 of 9 fields" },
  { icon: Check, name: "Finished", detail: "10:06 am" },
  { icon: Sparkles, name: "Summarised", detail: "10:06 am" },
  { icon: Webhook, name: "Webhook", detail: "Delivered" },
] as const;

const tracking = [
  ["utm_source", "linkedin"],
  ["utm_medium", "paid"],
  ["utm_campaign", "clinic-intake"],
  ["account_owner", "meera"],
] as const;

/** A finished response as a page the visitor can scroll. */
export function ResponseMock() {
  const scroller = useRef<HTMLDivElement>(null);
  // Until this moment the box is still moving to a part that was picked.
  const settlesAt = useRef(0);
  const [active, setActive] = useState("summary");
  const current = parts.find((part) => part.id === active) ?? parts[0];

  const goTo = (id: string) => {
    logTried("A response");
    setActive(id);
    settlesAt.current = performance.now() + 900;
    const box = scroller.current;
    const target = box?.querySelector<HTMLElement>(`[data-part="${id}"]`);
    if (!box || !target) return;
    const top =
      target.getBoundingClientRect().top -
      box.getBoundingClientRect().top +
      box.scrollTop;
    box.scrollTo({
      top: Math.max(0, top - 84),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  };

  // Scrolling by hand marks the part that is being read.
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const onScroll = () => {
      if (performance.now() < settlesAt.current) return;
      if (box.scrollTop + box.clientHeight >= box.scrollHeight - 4) {
        setActive("tracking");
        return;
      }
      const line = box.getBoundingClientRect().top + box.clientHeight * 0.4;
      let reading = "summary";
      for (const part of box.querySelectorAll<HTMLElement>("[data-part]"))
        if (part.getBoundingClientRect().top <= line)
          reading = part.dataset.part ?? reading;
      setActive(reading);
    };
    box.addEventListener("scroll", onScroll, { passive: true });
    return () => box.removeEventListener("scroll", onScroll);
  }, []);

  const block = (id: string, className: string, children: ReactNode) => (
    <section
      data-part={id}
      className={cn(
        "rounded-lg border bg-marketing-paper transition-[border-color,box-shadow] duration-300",
        id === active
          ? "border-marketing-blue-600 shadow-[0_0_0_3px_var(--color-marketing-answer-soft)]"
          : "border-marketing-hair",
        className,
      )}
    >
      {children}
    </section>
  );
  const heading = (text: string) => (
    <h3 className="font-body text-sm font-semibold">{text}</h3>
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[16.5rem_minmax(0,1fr)] lg:gap-10">
      <div>
        <div className="flex min-h-[4.5rem] items-start gap-3.5">
          <Companion onDark size={42} mood={current?.mood} className="mt-0.5" />
          <p
            key={active}
            className="mk-pop font-body text-[0.9375rem] leading-[1.5] text-white/80"
          >
            {current?.text}
          </p>
        </div>
        <ul className="mt-5 flex gap-1.5 overflow-x-auto [scrollbar-width:none] lg:mt-8 lg:block lg:border-t lg:border-white/10">
          {parts.map((part) => (
            <li
              key={part.id}
              className="shrink-0 lg:border-b lg:border-white/10"
            >
              <button
                type="button"
                aria-pressed={part.id === active}
                onClick={() => goTo(part.id)}
                className={cn(
                  "min-h-11 w-full rounded-lg border px-3.5 text-left font-body text-[0.9375rem] transition-colors duration-150 lg:rounded-none lg:border-0 lg:px-0",
                  part.id === active
                    ? "border-white/60 font-medium text-white"
                    : "border-white/15 text-white/65 hover:text-white",
                )}
              >
                {part.name}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <figure className="min-w-0">
        <div className="overflow-hidden rounded-xl bg-[#f4f5f7] text-marketing-ink">
          <div
            ref={scroller}
            // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region needs to be reachable by keyboard
            tabIndex={0}
            role="region"
            aria-label="Sample response, scrollable"
            className="h-[36rem] overflow-y-auto overscroll-auto font-body"
          >
            <header className="sticky top-0 z-10 flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-marketing-hair bg-marketing-paper px-5 py-3.5">
              <div className="mr-auto">
                <p className="font-semibold leading-tight">Priya Nair</p>
                <p className="mt-0.5 text-[0.8125rem] text-marketing-text">
                  26 December 2026, 10:06 am
                </p>
              </div>
              <span className="rounded-full bg-marketing-ink px-2.5 py-1 text-xs font-medium text-white">
                Finished
              </span>
            </header>

            <dl className="flex flex-wrap gap-x-8 gap-y-3 whitespace-nowrap border-b border-marketing-hair bg-marketing-paper px-5 py-3 text-[0.8125rem]">
              {[
                ["Time taken", "3 min 48 sec", Timer],
                ["Channel", "Web", Globe],
                ["Device", "iPhone, Safari"],
                ["Location", "Bengaluru, India"],
                ["Language", "English"],
              ].map(([name, value, icon]) => {
                const Icon = icon as typeof Timer | undefined;
                return (
                  <div key={String(name)}>
                    <dt className="text-xs text-marketing-text">
                      {String(name)}
                    </dt>
                    <dd className="mt-0.5 flex items-center gap-1.5 font-medium">
                      {Icon ? (
                        <Icon
                          className="size-3.5 text-marketing-text"
                          aria-hidden="true"
                        />
                      ) : null}
                      {String(value)}
                    </dd>
                  </div>
                );
              })}
            </dl>

            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:p-5">
              {block(
                "summary",
                "p-5",
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    {heading("Summary")}
                    <span className="ml-auto flex flex-wrap gap-1.5 text-xs">
                      {["Enthusiastic", "Positive", "Hot lead"].map((label) => (
                        <span
                          key={label}
                          className="rounded-full border border-marketing-hair px-2.5 py-1"
                        >
                          {label}
                        </span>
                      ))}
                    </span>
                  </div>
                  <p className="mt-2.5 max-w-[68ch] text-[0.9375rem] leading-[1.6] text-marketing-muted">
                    Priya wants to replace paper intake at six clinics with
                    forms in Hindi and English, for 120 staff. The budget is ₹20
                    lakh a year and they want to go live on 1 March.
                  </p>
                  <p className="mt-3 text-[0.9375rem] leading-[1.6]">
                    <span className="font-medium">They asked: </span>
                    Do you sign a data agreement?
                  </p>
                </>,
              )}

              {block(
                "answers",
                "px-5 pb-2 pt-5",
                <>
                  {heading("Collected information")}
                  <dl className="mt-2 text-[0.9375rem]">
                    {answers.map(([name, value]) => (
                      <div
                        key={name}
                        className="grid gap-x-6 border-b border-marketing-hair-soft py-2.5 last:border-b-0 sm:grid-cols-[10rem_minmax(0,1fr)]"
                      >
                        <dt className="text-marketing-text">{name}</dt>
                        <dd className="font-medium">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </>,
              )}

              {block(
                "chat",
                "p-5",
                <>
                  {heading("Chat history")}
                  <ol className="mt-4 grid gap-2.5 text-[0.9375rem] leading-[1.45]">
                    {chat.map((turn) => (
                      <li key={turn.ask} className="grid gap-2.5">
                        <p
                          className={cn(
                            "w-fit max-w-[85%] rounded-2xl rounded-bl-[5px] px-3.5 py-2",
                            turn.followUp
                              ? "bg-marketing-answer-soft shadow-[inset_0_0_0_1px_var(--color-marketing-blue-200)]"
                              : "bg-[#f0f2f5]",
                          )}
                        >
                          {turn.ask}
                        </p>
                        <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-[5px] bg-marketing-answer px-3.5 py-2 text-white">
                          {turn.answer}
                        </p>
                      </li>
                    ))}
                  </ol>
                </>,
              )}

              {block(
                "journey",
                "p-5",
                <>
                  {heading("Journey")}
                  <ol className="mt-4 grid gap-4 sm:grid-cols-5">
                    {journey.map(({ icon: Icon, name, detail }) => (
                      <li
                        key={name}
                        className="flex items-center gap-3 sm:block"
                      >
                        <span className="grid size-8 place-items-center rounded-full bg-marketing-ink text-white">
                          <Icon className="size-3.5" aria-hidden="true" />
                        </span>
                        <span className="block sm:mt-2">
                          <span className="block text-sm font-medium">
                            {name}
                          </span>
                          <span className="block text-[0.8125rem] text-marketing-text">
                            {detail}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ol>
                </>,
              )}

              {block(
                "tracking",
                "p-5",
                <>
                  {heading("Tracking")}
                  <dl className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2">
                    {tracking.map(([name, value]) => (
                      <div key={name}>
                        <dt className="mk-mono text-xs text-marketing-text">
                          {name}
                        </dt>
                        <dd className="mt-0.5 text-[0.9375rem] font-medium">
                          {value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </>,
              )}
            </div>
          </div>
        </div>
        <figcaption className="mt-3 font-body text-[0.8125rem] text-white/65">
          Scroll inside the page, or pick a part. Sample data.
        </figcaption>
      </figure>
    </div>
  );
}
