import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

/** Two tables from the app, drawn with sample data so they stay readable. */

const cell = "whitespace-nowrap border-b border-marketing-hair px-4 py-3";

function TableFrame({
  title,
  note,
  label,
  columns,
  children,
  onDark = false,
  className,
}: {
  title: string;
  note: string;
  label: string;
  columns: readonly string[];
  children: ReactNode;
  onDark?: boolean;
  className?: string;
}) {
  return (
    <figure className={cn("min-w-0", className)}>
      <div className="overflow-hidden rounded-xl border border-marketing-hair bg-marketing-paper font-body text-[0.875rem] text-marketing-ink">
        <div className="flex h-12 items-center justify-between gap-4 border-b border-marketing-hair px-4">
          <span className="truncate font-medium">{title}</span>
          <span className="shrink-0 text-[0.8125rem] text-marketing-text">
            {note}
          </span>
        </div>
        <section
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region needs to be reachable by keyboard
          tabIndex={0}
          aria-label={label}
          className="overflow-x-auto"
        >
          <table className="w-full border-collapse text-left">
            <thead className="bg-marketing-mist text-[0.8125rem] text-marketing-text">
              <tr>
                {columns.map((column) => (
                  <th
                    key={column}
                    scope="col"
                    className={cn(cell, "py-2.5 font-normal")}
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums [&>tr:last-child>td]:border-b-0">
              {children}
            </tbody>
          </table>
        </section>
      </div>
      <figcaption
        className={cn(
          "mt-3 font-body text-[0.8125rem]",
          onDark ? "text-white/70" : "text-marketing-text",
        )}
      >
        Sample data
      </figcaption>
    </figure>
  );
}

const responses = [
  [
    "Priya Nair",
    "Finished",
    "Hot lead",
    "120",
    "₹20 lakh / year",
    "1 Mar 2027",
  ],
  [
    "Arjun Menon",
    "Finished",
    "Warm lead",
    "45",
    "₹8 lakh / year",
    "10 Feb 2027",
  ],
  ["Lakshmi Pillai", "In progress", "", "80", "", ""],
  [
    "Sneha Iyer",
    "Finished",
    "Hot lead",
    "300",
    "₹45 lakh / year",
    "1 Apr 2027",
  ],
  [
    "Rahul Verma",
    "Finished",
    "Cold lead",
    "18",
    "₹3 lakh / year",
    "15 Jan 2027",
  ],
  ["Fatima Khan", "Abandoned", "", "60", "", ""],
] as const;

export function ResponsesTable({ className }: { className?: string }) {
  return (
    <TableFrame
      title="Demo request, responses"
      note="Export CSV"
      label="Sample responses table"
      columns={["Name", "Status", "Label", "Team size", "Budget", "Go live"]}
      className={className}
    >
      {responses.map(([name, status, label, size, budget, date]) => (
        <tr key={name}>
          <td className={cn(cell, "font-medium")}>{name}</td>
          <td className={cell}>
            <span
              className={cn(
                "rounded-full px-2.5 py-1 text-xs font-medium",
                status === "Finished"
                  ? "bg-marketing-ink text-white"
                  : status === "In progress"
                    ? "bg-marketing-answer-soft text-marketing-blue-700"
                    : "bg-marketing-mist text-marketing-muted",
              )}
            >
              {status}
            </span>
          </td>
          <td className={cn(cell, "text-marketing-muted")}>{label}</td>
          <td className={cell}>{size}</td>
          <td className={cell}>{budget}</td>
          <td className={cell}>{date}</td>
        </tr>
      ))}
    </TableFrame>
  );
}

const deliveries = [
  ["Delivered", "200", "184 ms", "1", "26 Dec, 10:06"],
  ["Delivered", "200", "171 ms", "1", "26 Dec, 09:41"],
  ["Delivered", "200", "203 ms", "3", "26 Dec, 09:12"],
  ["Delivered", "200", "166 ms", "1", "25 Dec, 18:30"],
  ["Delivered", "202", "148 ms", "1", "25 Dec, 16:02"],
] as const;

export function DeliveryLog({
  onDark,
  className,
}: { onDark?: boolean; className?: string }) {
  return (
    <TableFrame
      title="Delivery log"
      note="api.example.com/leads"
      label="Sample webhook delivery log"
      columns={["Status", "HTTP", "Latency", "Attempts", "Time"]}
      onDark={onDark}
      className={className}
    >
      {deliveries.map(([status, http, latency, attempts, time]) => (
        <tr key={time}>
          <td className={cn(cell, "font-medium")}>{status}</td>
          <td className={cell}>{http}</td>
          <td className={cell}>{latency}</td>
          <td className={cell}>{attempts}</td>
          <td className={cn(cell, "text-marketing-muted")}>{time}</td>
        </tr>
      ))}
    </TableFrame>
  );
}
