"use client";

import { pluralize } from "@/lib/pluralize";
import { FORM_LINK_COLUMN_KEY, type ShareLinkPlan } from "@/lib/shareLinks";
import { MAX_TRACKING_PARAM_VALUE_LENGTH } from "@convoform/db/src/schema";
import { Alert, AlertDescription, AlertTitle, Button } from "@convoform/ui";
import { Download } from "lucide-react";

type Props = {
  plan: ShareLinkPlan;
  hiddenFields: string[];
  onDownloadTemplate: () => void;
};

export function BulkShareLinksPlanSummary({
  plan,
  hiddenFields,
  onDownloadTemplate,
}: Props) {
  const mappedColumns = plan.mappings.filter(
    (mapping) => mapping.hiddenField !== null,
  );
  const linkColumn = plan.columns.find((column) => column.sourceIndex === null);
  const linkColumnRenamed =
    linkColumn !== undefined && linkColumn.label !== FORM_LINK_COLUMN_KEY;

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-sm">
          {pluralize(plan.summary.rowCount, "row")} ·{" "}
          {pluralize(
            plan.summary.rowCount - plan.summary.rowsWithoutValues,
            "link",
          )}{" "}
          from{" "}
          {pluralize(plan.summary.mappedColumnCount, "hidden field column")}.
        </p>

        <ul className="space-y-1 text-xs">
          {mappedColumns.map((mapping) => (
            <li
              key={mapping.columnIndex}
              className="flex flex-wrap items-baseline gap-1.5"
            >
              <span className="font-medium">{mapping.label}</span>
              <span className="text-muted-foreground">→</span>
              <span className="font-mono text-muted-foreground">
                ?{mapping.hiddenField}
              </span>
            </li>
          ))}
        </ul>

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

        {plan.summary.rowsWithoutValues > 0 && (
          <p className="text-xs text-muted-foreground">
            {pluralize(plan.summary.rowsWithoutValues, "row")}{" "}
            {plan.summary.rowsWithoutValues === 1 ? "has" : "have"} no hidden
            values. {plan.summary.rowsWithoutValues === 1 ? "Its" : "Their"}{" "}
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
    </div>
  );
}

function summarizeList(items: string[], max = 6) {
  const visible = items.slice(0, max);
  const remaining = items.length - visible.length;
  return `${visible.join(", ")}${remaining > 0 ? ` and ${remaining} more` : ""}`;
}
