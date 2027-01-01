"use client";

import type { DashboardBucket } from "@convoform/api";
import { Skeleton } from "@convoform/ui";
import dynamic from "next/dynamic";
import { useState } from "react";

import { CHART_COLORS } from "@/components/charts/chartColors";
import { ChartSwatch } from "@/components/charts/chartTooltip";
import { cn } from "@/lib/utils";
import { useFormLook } from "./formLook";
import type { FormSeries } from "./responsesChart";

/** Recharts is large, so only pages that draw a chart load it. */
const ResponsesChart = dynamic(
  () => import("./responsesChart").then((module) => module.ResponsesChart),
  { ssr: false, loading: () => <Skeleton className="h-full" /> },
);

type Props = { buckets: DashboardBucket[]; chartFormIds: string[] };

export function ResponsesByForm({ buckets, chartFormIds }: Props) {
  const getLook = useFormLook();
  const [highlightedKey, setHighlightedKey] = useState<string | null>(null);
  const series: FormSeries[] = [
    ...chartFormIds.flatMap((formId) => {
      const look = getLook(formId);
      return look ? [{ key: formId, ...look }] : [];
    }),
    { key: "other", label: "Other forms", color: CHART_COLORS.other },
  ];

  return (
    <>
      <div className="h-60">
        <ResponsesChart
          buckets={buckets}
          series={series}
          highlightedKey={highlightedKey}
        />
      </div>
      <ul
        aria-label="Highlight a form"
        className="mt-3 flex flex-wrap gap-x-5 gap-y-1"
      >
        {series.map(({ key, label, color }) => {
          const isHighlighted = highlightedKey === key;
          return (
            <li key={key} className="min-w-0">
              <button
                type="button"
                aria-pressed={isHighlighted}
                title={label}
                onClick={() => setHighlightedKey(isHighlighted ? null : key)}
                className={cn(
                  "flex h-6 max-w-64 items-center gap-2 rounded-sm text-sm underline-offset-4 hover:underline",
                  isHighlighted && "font-medium underline",
                )}
              >
                <ChartSwatch color={color} />
                <span className="truncate">{label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function ResponsesByFormSkeleton() {
  return (
    <>
      <Skeleton className="h-60" />
      <Skeleton className="mt-3 h-6 w-2/3" />
    </>
  );
}
