"use client";

import { CopyLinkButton } from "@/components/common/copyLinkButton";
import { useCopyFormShareLink } from "@/hooks/useCopyFormShareLink";
import { pluralize } from "@/lib/pluralize";
import type { ShareLinkPlan } from "@/lib/shareLinks";
import { Link2 } from "lucide-react";

const PREVIEW_ROW_COUNT = 3;
const PREVIEW_COLUMN_COUNT = 3;

type Props = {
  formId: string;
  plan: ShareLinkPlan;
  linkColumnLabel: string;
};

export function BulkShareLinksPreview({
  formId,
  plan,
  linkColumnLabel,
}: Props) {
  const handleCopy = useCopyFormShareLink(formId);
  const mappedColumns = plan.mappings.filter(
    (mapping) => mapping.hiddenField !== null,
  );
  const previewColumns = mappedColumns.slice(0, PREVIEW_COLUMN_COUNT);
  const previewRows = plan.rows.slice(0, PREVIEW_ROW_COUNT);

  if (plan.summary.mappedColumnCount === 0 || previewRows.length === 0) {
    return null;
  }

  return (
    <div className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium">Preview</p>
        <p className="text-xs text-muted-foreground">
          First {previewRows.length} of {pluralize(plan.rows.length, "row")}
          {mappedColumns.length > previewColumns.length
            ? ` · ${previewColumns.length} of ${mappedColumns.length} hidden fields`
            : ""}
        </p>
      </div>
      <div className="divide-y rounded-lg border">
        {previewRows.map((row) => (
          <div key={row.rowNumber} className="space-y-2 p-3">
            <div className="flex flex-wrap gap-1.5">
              {previewColumns.map((column) => {
                const value = row.cells[column.columnIndex] ?? "";

                return (
                  <span
                    key={column.columnIndex}
                    className="inline-flex max-w-full items-center gap-1 rounded-md border bg-background px-2 py-1 text-xs"
                  >
                    <span
                      className="max-w-[120px] truncate text-muted-foreground"
                      title={column.label}
                    >
                      {column.label}:
                    </span>
                    <span
                      className="max-w-[160px] truncate font-mono"
                      title={value || undefined}
                    >
                      {value || "—"}
                    </span>
                  </span>
                );
              })}
            </div>

            {row.link ? (
              <div className="flex items-center gap-2 rounded-md bg-muted/40 px-2 py-1.5">
                <Link2 className="size-3.5 shrink-0 text-muted-foreground" />
                <span
                  className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground"
                  title={row.link}
                >
                  {row.link}
                </span>
                <CopyLinkButton
                  label="Copy share link"
                  onCopy={() => handleCopy(row.link)}
                />
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                No hidden values in this row. {linkColumnLabel} is left empty.
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
