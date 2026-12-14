"use client";

import { pluralize } from "@/lib/pluralize";
import { FORM_LINK_COLUMN_KEY, type ShareLinkPlan } from "@/lib/shareLinks";
import { MAX_TRACKING_PARAM_VALUE_LENGTH } from "@convoform/db/src/schema";
import { Alert, AlertDescription, AlertTitle, Button } from "@convoform/ui";
import { Download } from "lucide-react";

type Props = {
  plan: ShareLinkPlan;
  linkCount: number;
  hiddenFields: string[];
  onDownloadTemplate: () => void;
};

export function BulkShareLinksPlanSummary({
  plan,
  linkCount,
  hiddenFields,
  onDownloadTemplate,
}: Props) {
  const mappedColumns = plan.mappings.filter(
    (mapping) => mapping.hiddenField !== null,
  );
  const linkColumn = plan.columns.find((column) => column.sourceIndex === null);
  const linkColumnRenamed =
    linkColumn !== undefined && linkColumn.label !== FORM_LINK_COLUMN_KEY;
  const rowsWithEmptyLinks = plan.summary.rowsWithoutValues;

  return (
    <div className="space-y-3">
      {plan.summary.mappedColumnCount === 0 && (
        <Alert variant="destructive">
          <AlertTitle>No columns match your hidden fields</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>
              Rename the headers to{" "}
              <span className="font-mono">{hiddenFields.join(", ")}</span>, or
              start from the template.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onDownloadTemplate}
            >
              <Download className="mr-2 size-4" />
              Download template
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <div>
        <p className="text-lg font-semibold">
          {linkCount === 0
            ? "No links ready"
            : `${pluralize(linkCount, "link")} ready`}
        </p>
        <p className="text-xs text-muted-foreground">
          {plan.summary.mappedColumnCount > 0
            ? `from ${pluralize(
                plan.summary.mappedColumnCount,
                "hidden field column",
              )}${
                plan.summary.rowCount !== linkCount
                  ? ` · ${pluralize(plan.summary.rowCount, "row")} in total`
                  : ""
              }`
            : "Match at least one column to start."}
        </p>
      </div>

      {mappedColumns.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {mappedColumns.map((mapping) => (
            <span
              key={mapping.columnIndex}
              className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-md border bg-background px-2 py-1 text-xs"
            >
              <span className="font-medium">{mapping.label}</span>
              <span className="text-muted-foreground">→</span>
              <span className="font-mono text-muted-foreground">
                ?{mapping.hiddenField}
              </span>
            </span>
          ))}
        </div>
      )}

      {plan.summary.unmatchedColumns.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Copied unchanged: {summarizeList(plan.summary.unmatchedColumns)}.
        </p>
      )}

      {plan.summary.missingHiddenFields.length > 0 && (
        <p className="text-xs text-amber-700">
          Not in this file: {summarizeList(plan.summary.missingHiddenFields)}.
          Those links leave the value empty.
        </p>
      )}

      {rowsWithEmptyLinks > 0 && (
        <p className="text-xs text-muted-foreground">
          {pluralize(rowsWithEmptyLinks, "row")}{" "}
          {rowsWithEmptyLinks === 1 ? "has" : "have"} no hidden values.{" "}
          {rowsWithEmptyLinks === 1 ? "Its" : "Their"}{" "}
          {linkColumn?.label ?? FORM_LINK_COLUMN_KEY} cell is left empty.
        </p>
      )}

      {plan.summary.longValueCount > 0 && (
        <p className="text-xs text-amber-700">
          {pluralize(plan.summary.longValueCount, "value")}{" "}
          {plan.summary.longValueCount === 1 ? "is" : "are"} longer than{" "}
          {MAX_TRACKING_PARAM_VALUE_LENGTH} characters. ConvoForm stores the
          first {MAX_TRACKING_PARAM_VALUE_LENGTH} characters.
        </p>
      )}

      {linkColumnRenamed && linkColumn && (
        <p className="text-xs text-amber-700">
          Your file already has a {FORM_LINK_COLUMN_KEY} column, so the
          generated links are in {linkColumn.label}.
        </p>
      )}
    </div>
  );
}

function summarizeList(items: string[], max = 6) {
  const visible = items.slice(0, max);
  const remaining = items.length - visible.length;
  return `${visible.join(", ")}${remaining > 0 ? ` and ${remaining} more` : ""}`;
}
