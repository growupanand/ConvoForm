import Link from "next/link";

import { cn } from "@/lib/utils";

/** The same meaning keeps the same color in every section. */
export const CHART_COLORS = {
  answered: "bg-brand-600",
  leftHere: "bg-[#f47230]",
  lead: "bg-[#6a4ce2]",
} as const;

type ChartColor = keyof typeof CHART_COLORS;
type LegendColor = Exclude<ChartColor, "lead">;

const LEGEND_LABELS: Record<LegendColor, string> = {
  answered: "Answered",
  leftHere: "Left here",
};

export function ChartLegend({ colors }: { colors: LegendColor[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {colors.map((color) => (
        <li key={color} className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className={cn("size-3 rounded-[3px]", CHART_COLORS[color])}
          />
          {LEGEND_LABELS[color]}
        </li>
      ))}
    </ul>
  );
}

type ChartRow = { label: string; count: number };

/** Horizontal bars, for named things such as options or file types. */
export function BarList({
  rows,
  fullCount,
  color = "answered",
}: {
  rows: (ChartRow & { href?: string })[];
  color?: ChartColor;
  /** The count a full-width bar stands for. Defaults to the highest count. */
  fullCount?: number;
}) {
  const highest = Math.max(1, fullCount ?? 0, ...rows.map((row) => row.count));

  return (
    <ul className="grid content-start gap-2">
      {rows.map((row, index) => (
        <li
          // Two options can have the same label.
          key={`${row.label}-${index}`}
          className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_2.5rem] items-center gap-3"
        >
          <span className="wrap-anywhere">
            {row.href ? (
              <Link
                href={row.href}
                className="underline decoration-muted-foreground/50 underline-offset-4 hover:decoration-current"
              >
                {row.label}
              </Link>
            ) : (
              row.label
            )}
          </span>
          <span
            aria-hidden="true"
            className={cn(
              "h-3 rounded-r-sm rounded-l-[2px]",
              CHART_COLORS[color],
            )}
            style={{ width: `${(row.count / highest) * 100}%` }}
          />
          <span
            className={cn(
              "text-right font-medium tabular-nums",
              row.count === 0 && "text-muted-foreground",
            )}
          >
            {row.count}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Vertical bars, for things with a natural order such as numbers or months. */
export function ColumnChart({ columns }: { columns: ChartRow[] }) {
  const highest = Math.max(1, ...columns.map((column) => column.count));

  return (
    <ul className="grid auto-cols-fr grid-flow-col gap-0.5 text-center text-xs">
      {columns.map((column) => (
        <li
          key={column.label}
          className="flex min-w-0 flex-col-reverse gap-1.5"
        >
          <span className="min-h-8 wrap-anywhere text-muted-foreground">
            {column.label}
          </span>
          <span className="flex h-28 flex-col items-center justify-end border-b">
            <span className="font-medium tabular-nums">{column.count}</span>
            <span
              aria-hidden="true"
              className={cn(
                "w-full max-w-6 rounded-t-sm",
                CHART_COLORS.answered,
              )}
              style={{ height: `${(column.count / highest) * 80}%` }}
            />
          </span>
        </li>
      ))}
    </ul>
  );
}
