"use client";

import "../scenes.css";
import { cn } from "@/lib/utils";
import { Pause, Play, RotateCcw } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { Bubble, Container } from "../ui";
import { useSequence } from "../useSequence";

const STEP_MS = [700, 1300, 1500, 1500, 900, 900, 1100, 800, 900] as const;

type Line = {
  at: number;
  voice: "form" | "person";
  text: string;
  saves?: { cell: "budget" | "start"; at: number };
};

const lines: readonly Line[] = [
  {
    at: 1,
    voice: "form",
    text: "Lovely, a kitchen and living room. Do you have a rough budget in mind?",
  },
  {
    at: 2,
    voice: "person",
    text: "not sure yet, what do people usually spend?",
  },
  {
    at: 3,
    voice: "form",
    text: "It varies a lot, so a wide range is fine. Closer to ₹5–8 lakh, or ₹10 lakh and above?",
  },
  {
    at: 4,
    voice: "person",
    text: "above 10, maybe 12 with the kitchen",
    saves: { cell: "budget", at: 5 },
  },
  { at: 6, voice: "form", text: "When would you like work to begin?" },
  {
    at: 7,
    voice: "person",
    text: "first week of Feb",
    saves: { cell: "start", at: 8 },
  },
];

const earlierRows = [
  ["Arjun Menon", "Café or shop", "₹18–20 lakh", "20 Jan 2027", "Hot lead"],
  ["Sneha Iyer", "Home", "₹3–4 lakh", "10 Apr 2027", "Warm lead"],
] as const;

const columns = ["Name", "Space", "Budget", "Start date", "Label"] as const;

/** Sends a copy of the answer from its bubble to the cell it was saved in. */
function flyToCell(root: HTMLElement, cell: string) {
  const from = root.querySelector<HTMLElement>(`[data-answer="${cell}"]`);
  const to = [
    ...root.querySelectorAll<HTMLElement>(`[data-cell="${cell}"]`),
  ].find((element) => element.offsetParent !== null);
  if (!from || !to) return;

  const start = from.getBoundingClientRect();
  const end = to.getBoundingClientRect();
  if (end.top > window.innerHeight) return;

  const chip = document.createElement("div");
  chip.setAttribute("aria-hidden", "true");
  chip.className = "fixed z-40 rounded-xl bg-marketing-answer";
  Object.assign(chip.style, {
    left: `${start.left}px`,
    top: `${start.top}px`,
    width: `${start.width}px`,
    height: `${start.height}px`,
    transformOrigin: "0 0",
    pointerEvents: "none",
  });
  root.appendChild(chip);

  const scale = `scale(${end.width / start.width}, ${end.height / start.height})`;
  chip
    .animate(
      [
        { transform: "none", opacity: 0.9 },
        {
          transform: `translate(${end.left - start.left}px, ${end.top - start.top}px) ${scale}`,
          opacity: 0.75,
        },
      ],
      { duration: 620, easing: "cubic-bezier(0.65, 0, 0.35, 1)" },
    )
    .finished.catch(() => undefined)
    .finally(() => chip.remove());
}

function Saved({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span className="scene-item inline-block" data-on={on}>
      {children}
    </span>
  );
}

export function HeroStage({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const { step, phase, canPlay, toggle } = useSequence(stageRef, STEP_MS);

  useEffect(() => {
    if (phase !== "playing" || !rootRef.current) return;
    const line = lines.find((item) => item.saves?.at === step);
    if (line?.saves) flyToCell(rootRef.current, line.saves.cell);
  }, [phase, step]);

  const control =
    phase === "playing"
      ? { Icon: Pause, label: "Pause" }
      : phase === "paused"
        ? { Icon: Play, label: "Play" }
        : { Icon: RotateCcw, label: "Replay" };

  const budgetOn = step >= 5;
  const startOn = step >= 8;
  const labelOn = step >= 9;

  const cellClass = (on: boolean) =>
    cn("scene-cell", on ? "bg-marketing-answer-soft" : "bg-marketing-answer");

  return (
    <div ref={rootRef} className="scene" data-phase={phase}>
      <Container className="grid items-end gap-12 pb-12 pt-14 sm:pt-20 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-16 lg:pb-14">
        <div className="min-w-0 lg:self-center">{children}</div>

        <div
          ref={stageRef}
          role="group"
          aria-label="Example conversation: a vague budget answer gets a follow-up, and the clear answer is saved."
          className="grid min-w-0 gap-2.5"
        >
          {lines.map((line) => (
            <div key={line.text} className="relative">
              {line.voice === "form" &&
              (phase === "playing" || phase === "paused") &&
              step === line.at - 1 ? (
                <Bubble
                  voice="form"
                  onDark
                  className="absolute left-0 top-0 text-marketing-blue-600"
                >
                  <span className="scene-dots" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                </Bubble>
              ) : null}
              <div
                className="scene-item"
                data-on={step >= line.at}
                data-from={line.voice === "form" ? "left" : "right"}
              >
                <Bubble voice={line.voice} onDark>
                  <span data-answer={line.saves?.cell}>{line.text}</span>
                </Bubble>
              </div>
            </div>
          ))}
        </div>
      </Container>

      <div className="bg-[linear-gradient(to_bottom,var(--color-marketing-blue-600)_50%,var(--color-marketing-paper)_50%)]">
        <Container>
          <div className="overflow-hidden rounded-2xl bg-marketing-paper text-marketing-ink shadow-[0_24px_60px_-28px_rgba(11,21,51,0.55)]">
            <table className="hidden w-full table-fixed border-collapse text-left font-body text-[0.9375rem] tabular-nums sm:table">
              <caption className="sr-only">
                Responses table with sample data. The last row is filled in by
                the conversation above.
              </caption>
              <thead>
                <tr className="border-b border-marketing-hair text-sm text-marketing-text">
                  {columns.map((column) => (
                    <th
                      key={column}
                      scope="col"
                      className="px-5 py-3 font-medium"
                    >
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {earlierRows.map((row) => (
                  <tr
                    key={row[0]}
                    className="border-b border-marketing-hair-soft text-marketing-muted"
                  >
                    {row.map((value) => (
                      <td key={value} className="px-5 py-3.5">
                        {value}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr className="font-semibold">
                  <td className="px-5 py-3.5">Priya Nair</td>
                  <td className="px-5 py-3.5">Home</td>
                  <td
                    data-cell="budget"
                    className={cn(
                      "px-5 py-3.5",
                      budgetOn && cellClass(step > 5 || phase === "done"),
                    )}
                  >
                    <Saved on={budgetOn}>₹10–12 lakh</Saved>
                  </td>
                  <td
                    data-cell="start"
                    className={cn(
                      "px-5 py-3.5",
                      startOn && cellClass(step > 8 || phase === "done"),
                    )}
                  >
                    <Saved on={startOn}>1 Feb 2027</Saved>
                  </td>
                  <td className="px-5 py-3.5">
                    <Saved on={labelOn}>Hot lead</Saved>
                  </td>
                </tr>
              </tbody>
            </table>

            <dl className="grid grid-cols-2 font-body sm:hidden">
              {[
                { term: "Name", value: "Priya Nair", on: true },
                { term: "Space", value: "Home", on: true },
                {
                  term: "Budget",
                  value: "₹10–12 lakh",
                  on: budgetOn,
                  cell: "budget",
                },
                {
                  term: "Start date",
                  value: "1 Feb 2027",
                  on: startOn,
                  cell: "start",
                },
              ].map((item) => (
                <div
                  key={item.term}
                  data-cell={item.cell}
                  className={cn(
                    "border-b border-r border-marketing-hair-soft px-4 py-3",
                    item.cell && item.on && cellClass(true),
                  )}
                >
                  <dt className="text-sm text-marketing-text">{item.term}</dt>
                  <dd className="mt-0.5 font-semibold">
                    <Saved on={item.on}>{item.value}</Saved>
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="flex min-h-11 items-center justify-between gap-4 pt-2 font-body text-sm text-marketing-text">
            <p>
              Illustrative data. Every answer lands in your responses table.
            </p>
            {canPlay ? (
              <button
                type="button"
                onClick={toggle}
                aria-label={`${control.label} animation`}
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-2 font-medium text-marketing-blue-700"
              >
                <control.Icon className="size-3.5" aria-hidden="true" />
                {control.label}
              </button>
            ) : null}
          </div>
        </Container>
      </div>
    </div>
  );
}
