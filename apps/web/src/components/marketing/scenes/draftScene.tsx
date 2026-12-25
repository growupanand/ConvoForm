"use client";

import "../scenes.css";
import {
  AlignLeft,
  AtSign,
  CalendarDays,
  Camera,
  CircleDot,
  IndianRupee,
  type LucideIcon,
  User,
} from "lucide-react";
import { useRef } from "react";
import { useSequence } from "../useSequence";

const PROMPT =
  "I run an interior design studio in Kochi. Ask new clients what they want to change, their budget, when they want to start, and a photo of the space.";

const fields: ReadonlyArray<{ icon: LucideIcon; name: string; type: string }> =
  [
    { icon: User, name: "Full name", type: "Text" },
    { icon: AtSign, name: "Email", type: "Text" },
    { icon: CircleDot, name: "Type of space", type: "Multiple choice" },
    { icon: AlignLeft, name: "Project details", type: "Long text" },
    { icon: IndianRupee, name: "Budget range", type: "Text" },
    { icon: CalendarDays, name: "Start date", type: "Date" },
    { icon: Camera, name: "Photo of the space", type: "Photo" },
  ];

const WORDS = PROMPT.split(" ");
const DURATIONS = [
  ...WORDS.map(() => 55),
  700,
  ...fields.map(() => 210),
] as const;

/** A description becomes a list of typed fields. */
export function DraftScene() {
  const ref = useRef<HTMLDivElement>(null);
  const { step, phase } = useSequence(ref, DURATIONS);
  const fieldStart = WORDS.length + 1;

  return (
    <figure>
      <div
        ref={ref}
        data-phase={phase}
        className="scene grid gap-4 rounded-3xl bg-marketing-sky p-5 sm:p-8"
      >
        <p className="ml-auto max-w-[34rem] rounded-[1.375rem] rounded-br-md bg-marketing-answer px-5 py-4 font-body text-base leading-normal text-marketing-ink">
          {WORDS.map((word, index) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: the words of one fixed sentence
              key={`${word}-${index}`}
              style={{ opacity: step > index ? 1 : 0 }}
            >
              {word}{" "}
            </span>
          ))}
        </p>

        <ul className="mr-auto w-full max-w-[34rem] overflow-hidden rounded-[1.375rem] rounded-bl-md bg-marketing-paper">
          {fields.map((field, index) => {
            const Icon = field.icon;
            return (
              <li
                key={field.name}
                className="scene-item flex items-center gap-3 border-b border-marketing-hair-soft px-5 py-3 font-body last:border-b-0"
                data-on={step >= fieldStart + index + 1}
              >
                <Icon
                  className="size-4 shrink-0 text-marketing-blue-600"
                  aria-hidden="true"
                />
                <span className="font-semibold">{field.name}</span>
                <span className="ml-auto text-sm text-marketing-text">
                  {field.type}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      <figcaption className="mt-3 font-body text-sm text-marketing-text">
        Illustrative draft. You review and edit every field before saving.
      </figcaption>
    </figure>
  );
}
