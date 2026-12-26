"use client";

import "../scenes.css";
import {
  customerFeedbackUseCasePath,
  jobApplicationUseCasePath,
  leadCaptureUseCasePath,
  studyAbroadUseCasePath,
} from "@/lib/marketingPaths";
import { cn } from "@/lib/utils";
import {
  AlignLeft,
  CalendarDays,
  Camera,
  CircleDot,
  FileUp,
  Hash,
  type LucideIcon,
  Star,
  Video,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SceneControl } from "../sceneControl";
import { prefersStatic, useRotation } from "../useSequence";
import { logTried } from "../visitLog";

const types = {
  text: { icon: AlignLeft, label: "Text" },
  choice: { icon: CircleDot, label: "Multiple choice" },
  number: { icon: Hash, label: "Number" },
  date: { icon: CalendarDays, label: "Date" },
  rating: { icon: Star, label: "Rating" },
  file: { icon: FileUp, label: "File" },
  photo: { icon: Camera, label: "Photo" },
  video: { icon: Video, label: "Video" },
} satisfies Record<string, { icon: LucideIcon; label: string }>;

type Example = {
  name: string;
  prompt: string;
  fields: ReadonlyArray<readonly [string, keyof typeof types]>;
  useCase?: string;
};

const examples: readonly Example[] = [
  {
    name: "Sales enquiry",
    prompt:
      "Qualify people who ask for a demo of our software. I need their company, how many people will use it, what they use today, a yearly budget and when they want to start.",
    fields: [
      ["Full name", "text"],
      ["Work email", "text"],
      ["Company", "text"],
      ["Number of users", "number"],
      ["Current tool", "text"],
      ["Yearly budget", "text"],
      ["Start date", "date"],
    ],
    useCase: leadCaptureUseCasePath,
  },
  {
    name: "Job application",
    prompt:
      "Screen site engineers. Ask for years of experience, current and expected CTC, notice period and a résumé, then a one-minute video introduction.",
    fields: [
      ["Full name", "text"],
      ["Years of experience", "number"],
      ["Current CTC", "text"],
      ["Expected CTC", "text"],
      ["Notice period", "text"],
      ["Résumé", "file"],
      ["Introduction", "video"],
    ],
    useCase: jobApplicationUseCasePath,
  },
  {
    name: "Customer feedback",
    prompt:
      "Find out how a hotel stay went. Get a rating, what worked, what we should fix first, and whether we can call them about it.",
    fields: [
      ["Overall rating", "rating"],
      ["Date of stay", "date"],
      ["What worked", "text"],
      ["What to fix first", "text"],
      ["Can we call you", "choice"],
      ["Phone number", "text"],
    ],
    useCase: customerFeedbackUseCasePath,
  },
  {
    name: "Site inspection",
    prompt:
      "A report our field team fills in on their phones after each visit: the site, the date, condition of the equipment, a photo of any damage and what needs doing next.",
    fields: [
      ["Site name", "text"],
      ["Visit date", "date"],
      ["Equipment condition", "choice"],
      ["Photo of damage", "photo"],
      ["Next action", "text"],
      ["Urgency", "rating"],
    ],
  },
  {
    name: "Student intake",
    prompt:
      "Enquiries from students who want to study abroad. Ask which country and course, their last marks with the scale, a yearly budget and the intake they want.",
    fields: [
      ["Full name", "text"],
      ["Preferred country", "choice"],
      ["Course", "text"],
      ["Last marks", "text"],
      ["Yearly budget", "text"],
      ["Intake", "date"],
    ],
    useCase: studyAbroadUseCasePath,
  },
];

const EVERY_MS = 9000;
const WORD_MS = 45;
const FIELD_MS = 170;

/** A description becomes a list of typed fields. */
export function DraftScene({ links = true }: { links?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const { index, select, auto, running, toggleAuto, holdProps } = useRotation(
    ref,
    examples.length,
    EVERY_MS,
  );
  const example = examples[index] ?? examples[0];
  const words = example?.prompt.split(" ") ?? [];
  const total = words.length + 6 + (example?.fields.length ?? 0);
  const [tick, setTick] = useState(Number.POSITIVE_INFINITY);

  // A new example types itself out. The first one waits to be seen.
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (running) setSeen(true);
  }, [running]);
  useEffect(() => {
    if (seen && !prefersStatic()) setTick(0);
  }, [index, seen]);
  useEffect(() => {
    if (tick >= total) return;
    const timer = setTimeout(
      () => setTick((current) => current + 1),
      tick < words.length ? WORD_MS : FIELD_MS,
    );
    return () => clearTimeout(timer);
  }, [tick, total, words.length]);

  if (!example) return null;

  return (
    <div ref={ref} {...holdProps}>
      <div className="overflow-hidden rounded-xl border border-marketing-hair bg-marketing-paper">
        <div
          role="group"
          aria-label="Example descriptions"
          className="flex overflow-x-auto border-b border-marketing-hair bg-marketing-mist [scrollbar-width:none]"
        >
          {examples.map((item, i) => (
            <button
              key={item.name}
              type="button"
              aria-pressed={i === index}
              onClick={() => {
                logTried("AI drafts");
                select(i);
              }}
              className={cn(
                "relative min-h-12 shrink-0 grow border-r border-marketing-hair px-4 font-body text-sm transition-colors duration-150 last:border-r-0",
                i === index
                  ? "bg-marketing-paper font-medium text-marketing-ink"
                  : "text-marketing-text hover:text-marketing-ink",
              )}
            >
              {item.name}
              {i === index && auto ? (
                <span
                  key={index}
                  aria-hidden="true"
                  data-running={running}
                  className="mk-timer absolute inset-x-0 bottom-0 h-0.5 bg-marketing-blue-600"
                  style={{ animationDuration: `${EVERY_MS}ms` }}
                />
              ) : null}
            </button>
          ))}
        </div>

        <div className="grid lg:grid-cols-2">
          <div className="border-b border-marketing-hair p-5 sm:p-7 lg:border-b-0 lg:border-r">
            <p className="font-body text-sm text-marketing-text">
              You describe it
            </p>
            <p className="mt-3 min-h-[8.5rem] font-body text-[1.0625rem] leading-[1.6] text-marketing-ink sm:min-h-[7rem] lg:min-h-[12rem]">
              {words.map((word, i) => (
                <span
                  key={`${example.name}-${i}`}
                  className="transition-opacity duration-200"
                  style={{ opacity: tick > i ? 1 : 0 }}
                >
                  {word}{" "}
                </span>
              ))}
            </p>
            {links ? (
              <p className="mt-4 min-h-8 font-body text-sm">
                {example.useCase ? (
                  <Link
                    href={example.useCase}
                    className="inline-flex min-h-8 items-center text-marketing-blue-700 underline decoration-marketing-blue-200 underline-offset-4 hover:decoration-marketing-blue-600"
                  >
                    See this use case
                  </Link>
                ) : null}
              </p>
            ) : null}
          </div>
          <div className="p-5 sm:p-7">
            <p className="font-body text-sm text-marketing-text">
              You get a draft to edit
            </p>
            <ul className="mt-2 min-h-[20.5rem]">
              {example.fields.map(([name, type], i) => {
                const { icon: Icon, label } = types[type];
                return (
                  <li
                    key={`${example.name}-${name}`}
                    data-on={tick >= words.length + 6 + i}
                    className="scene-item flex min-h-[2.875rem] items-center gap-3 border-b border-marketing-hair-soft font-body text-[0.9375rem] last:border-b-0"
                  >
                    <Icon
                      className="size-4 shrink-0 text-marketing-blue-600"
                      aria-hidden="true"
                    />
                    <span className="font-medium">{name}</span>
                    <span className="ml-auto text-sm text-marketing-text">
                      {label}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
      <div className="mt-1 flex min-h-11 items-center justify-between gap-4 font-body text-[0.8125rem] text-marketing-text">
        <p>Illustrative drafts. You review every field before you publish.</p>
        <SceneControl playing={auto} onToggle={toggleAuto} what="examples" />
      </div>
    </div>
  );
}
