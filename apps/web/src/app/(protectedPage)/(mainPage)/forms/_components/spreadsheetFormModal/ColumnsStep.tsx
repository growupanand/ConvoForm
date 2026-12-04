"use client";

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Checkbox,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@convoform/ui";
import { Loader2, RefreshCw } from "lucide-react";

import type {
  EditableColumn,
  SpreadsheetWizardState,
  SuggestedInputType,
} from "./types";

const INPUT_TYPE_OPTIONS: Array<{
  value: SuggestedInputType;
  label: string;
}> = [
  { value: "text", label: "Text" },
  { value: "datePicker", label: "Date" },
  { value: "multipleChoice", label: "Multiple choice" },
];

interface ColumnsStepProps {
  state: SpreadsheetWizardState;
  isLoading: boolean;
  onTabChange: (tabTitle: string) => void;
  onHeaderRowChange: (headerRow: number) => void;
  onReloadColumns: () => void;
  onToggleColumn: (columnIndex: number) => void;
  onUpdateColumn: (columnIndex: number, patch: Partial<EditableColumn>) => void;
  onSelectAll: (selected: boolean) => void;
  onBack: () => void;
  onNext: () => void;
}

export function ColumnsStep({
  state,
  isLoading,
  onTabChange,
  onHeaderRowChange,
  onReloadColumns,
  onToggleColumn,
  onUpdateColumn,
  onSelectAll,
  onBack,
  onNext,
}: ColumnsStepProps) {
  const selectedCount = state.columns.filter(
    (column) => column.selected,
  ).length;
  const preview = state.preview;
  const isHeaderRowStale = state.headerRow !== state.columnsHeaderRow;
  const sourceLabel =
    state.source?.type === "google_sheet"
      ? state.source.spreadsheetName
      : state.source?.fileName;

  if (!preview) return null;

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <p className="text-sm font-medium">{sourceLabel}</p>
        <p className="text-sm text-muted-foreground">
          Choose the columns ConvoForm should ask about. Unchecked columns are
          never asked and are never written to.
        </p>
      </div>

      {state.error && (
        <Alert variant="destructive">
          <AlertTitle>Could not load the columns</AlertTitle>
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}

      {preview.warnings.length > 0 && (
        <Alert>
          <AlertTitle>Check before continuing</AlertTitle>
          <AlertDescription>{preview.warnings.join(" ")}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-end gap-3 rounded-md border bg-muted/40 p-3">
        {preview.tabs.length > 1 && (
          <div className="grid gap-1.5">
            <Label htmlFor="spreadsheet-tab">Tab</Label>
            <Select value={state.tabTitle} onValueChange={onTabChange}>
              <SelectTrigger id="spreadsheet-tab" className="w-48">
                <SelectValue placeholder="Choose a tab" />
              </SelectTrigger>
              <SelectContent>
                {preview.tabs.map((tab) => (
                  <SelectItem key={tab.title} value={tab.title}>
                    {tab.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="grid gap-1.5">
          <Label htmlFor="header-row">Header row</Label>
          <Input
            id="header-row"
            type="number"
            min={1}
            max={100}
            value={state.headerRow}
            onChange={(event) => onHeaderRowChange(Number(event.target.value))}
            className="w-28"
          />
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onReloadColumns}
          disabled={isLoading}
        >
          {isLoading ? (
            <Loader2 className="mr-2 size-4 animate-spin" />
          ) : (
            <RefreshCw className="mr-2 size-4" />
          )}
          Reload columns
        </Button>

        {isHeaderRowStale && (
          <p className="w-full text-xs text-amber-700">
            Reload the columns to use row {state.headerRow} as the header.
          </p>
        )}

        {preview.headerRowCandidates.length > 1 && (
          <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
            <span>Detected:</span>
            {preview.headerRowCandidates.map((row) => (
              <Button
                key={row}
                type="button"
                size="xs"
                variant={state.headerRow === row ? "secondary" : "ghost"}
                onClick={() => onHeaderRowChange(row)}
              >
                Row {row}
              </Button>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {selectedCount} of {state.columns.length} columns selected
        </p>
        <div className="flex gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onSelectAll(true)}
          >
            Select all
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onSelectAll(false)}
          >
            Clear
          </Button>
        </div>
      </div>

      <div className="max-h-[45vh] overflow-auto rounded-md border">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-background">
            <TableRow>
              <TableHead className="w-16">Ask</TableHead>
              <TableHead>Column</TableHead>
              <TableHead className="w-40">Input type</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {state.columns.map((column) => (
              <TableRow key={column.columnIndex}>
                <TableCell>
                  <Checkbox
                    checked={column.selected}
                    onCheckedChange={() => onToggleColumn(column.columnIndex)}
                    aria-label={`Ask about ${column.headerText}`}
                  />
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="font-mono text-xs">
                      {column.columnLetter}
                    </Badge>
                    <span className="font-medium">{column.headerText}</span>
                    {column.isFormula && (
                      <Badge variant="secondary" className="text-xs">
                        Formula column
                      </Badge>
                    )}
                  </div>
                  {column.sampleValue ? (
                    <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
                      Example: {column.sampleValue}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-muted-foreground">
                      No sample value
                    </p>
                  )}
                </TableCell>
                <TableCell>
                  <Select
                    value={column.inputType}
                    onValueChange={(value) =>
                      onUpdateColumn(column.columnIndex, {
                        inputType: value as SuggestedInputType,
                        optionsText:
                          value === "multipleChoice" && !column.optionsText
                            ? column.suggestedOptions.join(", ")
                            : column.optionsText,
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {INPUT_TYPE_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="flex justify-between gap-3">
        <Button type="button" variant="outline" onClick={onBack}>
          Back
        </Button>
        <Button
          type="button"
          onClick={onNext}
          disabled={selectedCount === 0 || isLoading || isHeaderRowStale}
        >
          Review questions
        </Button>
      </div>
    </div>
  );
}
