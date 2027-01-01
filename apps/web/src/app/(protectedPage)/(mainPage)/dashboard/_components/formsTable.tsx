"use client";

import type { DashboardFormTotals } from "@convoform/api";
import { Skeleton } from "@convoform/ui";
import Link from "next/link";

import { ChartSwatch } from "@/components/charts/chartTooltip";
import { timeAgo } from "@/lib/utils";
import { getFinishRate } from "./dashboard.utils";
import { useFormLook } from "./formLook";

/** The rest is one click away, on the forms page. */
const MAX_ROWS = 5;

export function FormsTable({ forms }: { forms: DashboardFormTotals[] }) {
  const getLook = useFormLook();

  return (
    <TableShell>
      {forms.length === 0 && (
        <tr className="border-t">
          <td colSpan={5} className="py-2 text-muted-foreground">
            No responses in this period.
          </td>
        </tr>
      )}
      {forms.slice(0, MAX_ROWS).map((form) => {
        const look = getLook(form.formId);
        if (!look) return null;

        return (
          <tr key={form.formId} className="border-t [&>td]:text-right">
            <th scope="row" className="py-2 pr-4 text-left font-normal">
              <span className="flex items-center gap-2">
                <ChartSwatch color={look.color} />
                <Link
                  href={`/forms/${form.formId}/conversations`}
                  title={look.label}
                  className="truncate underline-offset-4 hover:underline"
                >
                  {look.label}
                </Link>
              </span>
            </th>
            <td className="tabular-nums">{form.startedCount}</td>
            <td className="tabular-nums">{form.finishedCount}</td>
            <td className="tabular-nums">{getFinishRate(form)}%</td>
            <td className="text-muted-foreground text-sm">
              {timeAgo(form.lastStartedAt)}
            </td>
          </tr>
        );
      })}
    </TableShell>
  );
}

export function FormsTableSkeleton() {
  return (
    <TableShell>
      {Array.from({ length: MAX_ROWS }, (_, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: placeholders never change order
        <tr key={index} className="border-t">
          <td colSpan={5} className="py-2">
            <Skeleton className="h-6" />
          </td>
        </tr>
      ))}
    </TableShell>
  );
}

/** Keeps room for every row, so the cards below never move. */
function TableShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-[14.5625rem]">
      <table className="w-full table-fixed">
        <thead>
          <tr className="text-right text-muted-foreground text-sm [&>th]:pb-2 [&>th]:font-normal">
            <th scope="col" className="w-2/5 text-left">
              Form
            </th>
            <th scope="col">Started</th>
            <th scope="col">Finished</th>
            <th scope="col">Finish rate</th>
            <th scope="col">Last response</th>
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
