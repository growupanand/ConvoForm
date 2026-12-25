"use client";

import "../scenes.css";
import { FileDown, Mail, Sheet, Table2, Webhook } from "lucide-react";
import { useRef } from "react";
import { useSequence } from "../useSequence";

const destinations = [
  {
    icon: Sheet,
    name: "Google Sheets",
    detail: "Adds one row for each finished conversation",
    sample: "Priya Nair  |  Home  |  ₹10–12 lakh  |  1 Feb 2027",
  },
  {
    icon: Webhook,
    name: "Webhooks",
    detail: "Signed event to your URL, Zapier, Make or n8n",
    sample: "POST response.completed  →  200 in 184 ms",
  },
  {
    icon: Table2,
    name: "Your own Excel file",
    detail: "Download the workbook you started from, with responses filled in",
    sample: "clients.xlsx, filled copy",
  },
  {
    icon: FileDown,
    name: "CSV export",
    detail: "Answers, status and labels, one row per response",
    sample: "project-inquiry.csv",
  },
  {
    icon: Mail,
    name: "Email",
    detail: "A message when someone completes your form",
    sample: "New response for Project inquiry",
  },
] as const;

const DURATIONS = [600, 380, 380, 380, 380] as const;

/** One saved answer reaching each place it can go. */
export function DestinationsScene() {
  const ref = useRef<HTMLDivElement>(null);
  const { step, phase } = useSequence(ref, DURATIONS);

  return (
    <figure>
      <div ref={ref} data-phase={phase} className="scene">
        <p className="w-fit rounded-[1.375rem] rounded-bl-md bg-marketing-answer px-5 py-3.5 font-body font-semibold text-marketing-ink">
          Budget: ₹10–12 lakh
        </p>
        <ul className="ml-6 border-l-2 border-marketing-answer pt-6">
          {destinations.map((item, index) => {
            const Icon = item.icon;
            return (
              <li
                key={item.name}
                data-on={step >= index + 1}
                className="scene-item relative pb-6 pl-8 last:pb-0"
              >
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-3 h-0.5 w-5 bg-marketing-answer"
                />
                <div className="flex items-center gap-2.5">
                  <Icon
                    className="size-5 shrink-0 text-marketing-blue-600"
                    aria-hidden="true"
                  />
                  <span className="font-display text-xl font-semibold leading-tight">
                    {item.name}
                  </span>
                </div>
                <p className="mt-1 font-body text-[0.9375rem] text-marketing-muted">
                  {item.detail}
                </p>
                <p className="mt-2 w-fit max-w-full overflow-x-auto whitespace-pre rounded-md bg-marketing-sky px-3 py-1.5 font-body text-sm tabular-nums">
                  {item.sample}
                </p>
              </li>
            );
          })}
        </ul>
      </div>
      <figcaption className="mt-5 font-body text-sm text-marketing-text">
        Illustrative data
      </figcaption>
    </figure>
  );
}
