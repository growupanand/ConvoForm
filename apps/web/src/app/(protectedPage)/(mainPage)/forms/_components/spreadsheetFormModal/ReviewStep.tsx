"use client";

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from "@convoform/ui";
import { ArrowLeft } from "lucide-react";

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

interface ReviewStepProps {
  state: SpreadsheetWizardState;
  isCreating: boolean;
  onFormNameChange: (formName: string) => void;
  onUpdateColumn: (columnIndex: number, patch: Partial<EditableColumn>) => void;
  onBack: () => void;
  onCreate: () => void;
}

export function ReviewStep({
  state,
  isCreating,
  onFormNameChange,
  onUpdateColumn,
  onBack,
  onCreate,
}: ReviewStepProps) {
  const selectedColumns = state.columns.filter((column) => column.selected);
  const invalidField = selectedColumns.some(
    (column) => !column.fieldName.trim() || !column.fieldDescription.trim(),
  );
  const invalidChoices = selectedColumns.some(
    (column) =>
      column.inputType === "multipleChoice" &&
      splitOptions(column.optionsText).length < 2,
  );
  const fieldNames = selectedColumns.map((column) =>
    column.fieldName.trim().toLowerCase(),
  );
  const hasDuplicateFieldNames = new Set(fieldNames).size !== fieldNames.length;
  const canCreate =
    state.formName.trim().length > 0 &&
    selectedColumns.length > 0 &&
    !invalidField &&
    !invalidChoices &&
    !hasDuplicateFieldNames;

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <p className="text-sm font-medium">Review the questions</p>
        <p className="text-sm text-muted-foreground">
          These fields will be created in sheet order. You can edit them again
          in the form editor later.
        </p>
      </div>

      {state.error && (
        <Alert variant="destructive">
          <AlertTitle>Could not create the form</AlertTitle>
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-2">
        <Label htmlFor="spreadsheet-form-name">Form name</Label>
        <Input
          id="spreadsheet-form-name"
          value={state.formName}
          maxLength={200}
          onChange={(event) => onFormNameChange(event.target.value)}
          placeholder="For example: Student enquiry form"
        />
      </div>

      <div className="max-h-[45vh] space-y-3 overflow-y-auto pe-1">
        {selectedColumns.map((column) => (
          <Card key={column.columnIndex}>
            <CardContent className="space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="font-mono text-xs">
                  {column.columnLetter}
                </Badge>
                <span className="text-sm font-medium">{column.headerText}</span>
                {column.sampleValue && (
                  <span className="text-xs text-muted-foreground">
                    Example: {column.sampleValue}
                  </span>
                )}
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor={`field-name-${column.columnIndex}`}>
                  Field name
                </Label>
                <Input
                  id={`field-name-${column.columnIndex}`}
                  value={column.fieldName}
                  maxLength={200}
                  onChange={(event) =>
                    onUpdateColumn(column.columnIndex, {
                      fieldName: event.target.value,
                    })
                  }
                />
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor={`field-description-${column.columnIndex}`}>
                  Question instruction
                </Label>
                <Textarea
                  id={`field-description-${column.columnIndex}`}
                  value={column.fieldDescription}
                  maxLength={1000}
                  rows={2}
                  onChange={(event) =>
                    onUpdateColumn(column.columnIndex, {
                      fieldDescription: event.target.value,
                    })
                  }
                />
                <p className="text-xs text-muted-foreground">
                  ConvoForm uses this to phrase the question in the
                  conversation.
                </p>
              </div>

              <div className="grid gap-1.5 sm:max-w-xs">
                <Label htmlFor={`field-type-${column.columnIndex}`}>
                  Input type
                </Label>
                <Select
                  value={column.inputType}
                  onValueChange={(value) =>
                    onUpdateColumn(column.columnIndex, {
                      inputType: value as SuggestedInputType,
                    })
                  }
                >
                  <SelectTrigger id={`field-type-${column.columnIndex}`}>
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
              </div>

              {column.inputType === "multipleChoice" && (
                <div className="grid gap-1.5">
                  <Label htmlFor={`field-options-${column.columnIndex}`}>
                    Choices
                  </Label>
                  <Input
                    id={`field-options-${column.columnIndex}`}
                    value={column.optionsText}
                    onChange={(event) =>
                      onUpdateColumn(column.columnIndex, {
                        optionsText: event.target.value,
                      })
                    }
                    placeholder="Separate choices with commas"
                  />
                  <p className="text-xs text-muted-foreground">
                    Add at least two choices separated by commas.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {hasDuplicateFieldNames && (
        <p className="text-xs text-destructive">
          Give every field a unique name.
        </p>
      )}

      <div className="flex justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={onBack}
          disabled={isCreating}
        >
          <ArrowLeft className="mr-2 size-4" />
          Back to columns
        </Button>
        <Button
          type="button"
          onClick={onCreate}
          disabled={!canCreate || isCreating}
        >
          Create form
        </Button>
      </div>
    </div>
  );
}

function splitOptions(value: string): string[] {
  return value
    .split(",")
    .map((option) => option.trim())
    .filter(Boolean);
}
