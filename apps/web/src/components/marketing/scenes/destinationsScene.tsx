"use client";

import "../scenes.css";
import { cn } from "@/lib/utils";
import {
  Check,
  FileDown,
  FileSpreadsheet,
  type LucideIcon,
  Mail,
  Table2,
  Webhook,
} from "lucide-react";
import { type ReactNode, useRef } from "react";
import { SceneControl } from "../sceneControl";
import { useRotation } from "../useSequence";
import { logTried } from "../visitLog";

const columns = ["Name", "Team size", "Budget", "Go live"] as const;
const older = [
  ["Arjun Menon", "45", "₹8 lakh/yr", "10 Feb 2027"],
  ["Sneha Iyer", "300", "₹45 lakh/yr", "1 Apr 2027"],
  ["Rahul Verma", "18", "₹3 lakh/yr", "15 Jan 2027"],
] as const;
const latest = ["Priya Nair", "120", "₹20 lakh/yr", "1 Mar 2027"] as const;

function Window({
  icon: Icon,
  title,
  note,
  children,
}: {
  icon: LucideIcon;
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <div className="mk-pop flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-marketing-hair bg-marketing-paper font-body text-sm shadow-[0_30px_60px_-48px_rgba(14,17,22,0.5)]">
      <div className="flex h-12 shrink-0 items-center gap-2.5 border-b border-marketing-hair px-4">
        <Icon className="size-4 text-marketing-text" aria-hidden="true" />
        <span className="truncate font-medium">{title}</span>
        {note ? (
          <span className="ml-auto shrink-0 text-[0.8125rem] text-marketing-text">
            {note}
          </span>
        ) : null}
      </div>
      {children}
    </div>
  );
}

function Grid({ letters = false }: { letters?: boolean }) {
  const rows = [columns, ...older, latest];
  return (
    <div className="overflow-hidden text-[0.8125rem] tabular-nums">
      <table className="w-full table-fixed border-collapse text-left">
        <tbody>
          {letters ? (
            <tr className="bg-marketing-mist text-center text-xs text-marketing-text">
              <td className="w-8 border-b border-r border-marketing-hair" />
              {["A", "B", "C", "D"].map((letter) => (
                <td
                  key={letter}
                  className="border-b border-r border-marketing-hair py-1.5 last:border-r-0 max-sm:last:hidden"
                >
                  {letter}
                </td>
              ))}
            </tr>
          ) : null}
          {rows.map((row, i) => (
            <tr
              key={row[0]}
              className={cn(
                i === 0 && "font-semibold",
                i === rows.length - 1 &&
                  "bg-marketing-answer-soft font-medium shadow-[inset_0_0_0_1.5px_var(--color-marketing-blue-600)]",
              )}
            >
              <td className="w-8 border-b border-r border-marketing-hair bg-marketing-mist text-center text-xs font-normal text-marketing-text">
                {i + 1}
              </td>
              {row.map((cell) => (
                <td
                  key={cell}
                  className="truncate border-b border-r border-marketing-hair px-2 py-2.5 last:border-r-0 max-sm:last:hidden sm:px-3"
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
          {[6, 7, 8].map((n) => (
            <tr key={n}>
              <td className="border-b border-r border-marketing-hair bg-marketing-mist py-2.5 text-center text-xs text-marketing-text">
                {n}
              </td>
              {columns.map((column) => (
                <td
                  key={column}
                  className="border-b border-r border-marketing-hair last:border-r-0 max-sm:last:hidden"
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Json() {
  const line = (key: string, value: string, last = false) => (
    <span className="block pl-8">
      <span className="text-marketing-muted">"{key}"</span>:{" "}
      <span className="rounded bg-marketing-answer-soft px-1 text-marketing-ink">
        "{value}"
      </span>
      {last ? "" : ","}
    </span>
  );
  return (
    <div className="grid flex-1 grid-rows-[1fr_auto]">
      <pre className="overflow-hidden p-4 mk-mono text-[0.75rem] leading-[1.85] text-marketing-text sm:text-[0.8125rem]">
        <code>
          {"{"}
          <span className="block pl-4">"type": "response.completed",</span>
          <span className="block pl-4">"formName": "Demo request",</span>
          <span className="block pl-4">{'"fields": {'}</span>
          {line("Name", latest[0])}
          {line("Team size", latest[1])}
          {line("Budget", latest[2])}
          {line("Go live", latest[3], true)}
          <span className="block pl-4">{"}"}</span>
          {"}"}
        </code>
      </pre>
      <p className="flex items-center gap-2 border-t border-marketing-hair px-4 py-3 text-[0.8125rem]">
        <Check
          className="size-4 text-marketing-blue-600"
          strokeWidth={2.5}
          aria-hidden="true"
        />
        200 OK in 184 ms
        <span className="ml-auto text-marketing-text">1 attempt, signed</span>
      </p>
    </div>
  );
}

function Csv() {
  return (
    <div className="flex flex-1 flex-col">
      <pre className="overflow-hidden p-4 mk-mono text-[0.6875rem] leading-[2.1] text-marketing-text sm:text-[0.8125rem]">
        <code>
          <span className="block font-medium text-marketing-ink">
            {columns.join(",")}
          </span>
          {older.map((row) => (
            <span key={row[0]} className="block">
              {row.join(",")}
            </span>
          ))}
          <span className="block w-fit rounded bg-marketing-answer-soft px-1 text-marketing-ink">
            {latest.join(",")}
          </span>
        </code>
      </pre>
      <p className="mt-auto flex items-center gap-3 border-t border-marketing-hair px-4 py-3 text-[0.8125rem]">
        <FileDown
          className="size-4 text-marketing-blue-600"
          aria-hidden="true"
        />
        Downloaded
        <span className="ml-auto text-marketing-text">
          4 responses, with status and labels
        </span>
      </p>
    </div>
  );
}

function Email() {
  return (
    <div className="flex-1 p-5 sm:p-6">
      <p className="text-base font-semibold">New response for Demo request</p>
      <p className="mt-1 text-[0.8125rem] text-marketing-text">
        ConvoForm to you, just now
      </p>
      <dl className="mt-5 border-t border-marketing-hair">
        {columns.map((column, i) => (
          <div
            key={column}
            className="flex justify-between gap-6 border-b border-marketing-hair-soft py-2.5"
          >
            <dt className="text-marketing-text">{column}</dt>
            <dd className="font-medium">{latest[i]}</dd>
          </div>
        ))}
      </dl>
      <span className="mt-5 inline-flex min-h-10 items-center rounded-lg bg-marketing-ink px-4 font-medium text-white">
        View response
      </span>
    </div>
  );
}

const destinations: ReadonlyArray<{
  icon: LucideIcon;
  name: string;
  detail: string;
  preview: ReactNode;
}> = [
  {
    icon: Table2,
    name: "Google Sheets",
    detail: "Adds a row for each finished conversation.",
    preview: (
      <Window icon={Table2} title="Leads 2027" note="Row 5 added">
        <Grid letters />
      </Window>
    ),
  },
  {
    icon: Webhook,
    name: "Webhooks",
    detail: "Signed events for your server, Zapier, Make or n8n.",
    preview: (
      <Window
        icon={Webhook}
        title="POST api.example.com/leads"
        note="Delivered"
      >
        <Json />
      </Window>
    ),
  },
  {
    icon: FileSpreadsheet,
    name: "Excel",
    detail: "The workbook you started from, filled in.",
    preview: (
      <Window
        icon={FileSpreadsheet}
        title="demo-requests.xlsx"
        note="Filled copy"
      >
        <Grid letters />
      </Window>
    ),
  },
  {
    icon: FileDown,
    name: "CSV",
    detail: "Every answer, status and label in one file.",
    preview: (
      <Window icon={FileDown} title="demo-request.csv">
        <Csv />
      </Window>
    ),
  },
  {
    icon: Mail,
    name: "Email",
    detail: "A message each time someone finishes.",
    preview: (
      <Window icon={Mail} title="Inbox" note="1 new">
        <Email />
      </Window>
    ),
  },
];

const EVERY_MS = 5000;

/** One saved answer, shown in each place it can go. */
export function DestinationsScene() {
  const ref = useRef<HTMLDivElement>(null);
  const { index, select, auto, running, toggleAuto, holdProps } = useRotation(
    ref,
    destinations.length,
    EVERY_MS,
  );
  const current = destinations[index] ?? destinations[0];

  return (
    <div ref={ref} {...holdProps}>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12">
        <div>
          <ul className="border-t border-marketing-hair">
            {destinations.map((item, i) => {
              const on = i === index;
              return (
                <li key={item.name} className="border-b border-marketing-hair">
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      logTried("Integrations");
                      select(i);
                    }}
                    className={cn(
                      "group relative flex w-full items-start gap-4 py-4 text-left transition-colors duration-150",
                      on
                        ? "text-marketing-ink"
                        : "text-marketing-muted hover:text-marketing-ink",
                    )}
                  >
                    <item.icon
                      aria-hidden="true"
                      className={cn(
                        "mt-0.5 size-5 shrink-0 transition-colors duration-150",
                        on ? "text-marketing-blue-600" : "text-marketing-text",
                      )}
                    />
                    <span>
                      <span className="block font-display text-base font-semibold leading-snug tracking-[-0.01em]">
                        {item.name}
                      </span>
                      <span className="mt-0.5 block font-body text-[0.9375rem] leading-normal text-marketing-muted">
                        {item.detail}
                      </span>
                    </span>
                    {on ? (
                      <span
                        key={auto ? "auto" : "picked"}
                        aria-hidden="true"
                        data-running={running}
                        className={cn(
                          "absolute inset-x-0 -bottom-px h-px bg-marketing-blue-600",
                          auto && "mk-timer",
                        )}
                        style={{ animationDuration: `${EVERY_MS}ms` }}
                      />
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        <div
          role="group"
          aria-label={`${current?.name} preview`}
          className="min-w-0 rounded-xl bg-marketing-mist p-3 sm:p-8 lg:min-h-[27rem]"
        >
          <div key={current?.name} className="grid h-[24.5rem]">
            {current?.preview}
          </div>
        </div>
      </div>
      <div className="mt-1 flex min-h-11 items-center justify-between gap-4 font-body text-[0.8125rem] text-marketing-text">
        <p>Illustrative data</p>
        <SceneControl playing={auto} onToggle={toggleAuto} what="previews" />
      </div>
    </div>
  );
}
