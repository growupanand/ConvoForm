"use client";

import { CopyLinkButton } from "@/components/common/copyLinkButton";
import { useCopyFormShareLink } from "@/hooks/useCopyFormShareLink";
import type { ShareLinkPlan } from "@/lib/shareLinks";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@convoform/ui";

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
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium">Preview</p>
        <p className="text-xs text-muted-foreground">
          First {previewRows.length} of {plan.rows.length} rows
          {mappedColumns.length > previewColumns.length
            ? `, first ${previewColumns.length} hidden field columns`
            : ""}
        </p>
      </div>
      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              {previewColumns.map((column) => (
                <TableHead
                  key={column.columnIndex}
                  className="h-8 whitespace-nowrap px-2 py-1.5 text-xs"
                >
                  {column.label}
                </TableHead>
              ))}
              <TableHead className="h-8 min-w-[220px] px-2 py-1.5 text-xs">
                {linkColumnLabel}
              </TableHead>
              <TableHead className="h-8 w-10 px-2 py-1.5">
                <span className="sr-only">Copy</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {previewRows.map((row) => (
              <TableRow key={row.rowNumber}>
                {previewColumns.map((column) => {
                  const value = row.cells[column.columnIndex] ?? "";

                  return (
                    <TableCell
                      key={column.columnIndex}
                      className="max-w-[160px] truncate px-2 py-2 font-mono text-xs"
                      title={value}
                    >
                      {value || (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  );
                })}
                <TableCell className="max-w-[280px] px-2 py-2">
                  {row.link ? (
                    <span
                      className="block truncate font-mono text-xs"
                      title={row.link}
                    >
                      {row.link}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="px-1 py-2">
                  {row.link ? (
                    <CopyLinkButton
                      label="Copy share link"
                      onCopy={() => handleCopy(row.link)}
                    />
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
