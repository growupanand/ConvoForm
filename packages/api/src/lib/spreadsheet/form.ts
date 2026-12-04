import type { SpreadsheetColumnMapping } from "@convoform/db/src/schema";
import type { insertFormFieldSchema } from "@convoform/db/src/schema";
import type { z } from "zod/v4";

import {
  columnIndexToLetter,
  normalizeCell,
  suggestFieldDescription,
} from "./columns";
import type { SuggestedInputType } from "./types";
import { SpreadsheetValidationError } from "./types";

type SpreadsheetFormFieldInput = Omit<
  z.infer<typeof insertFormFieldSchema>,
  "formId"
>;

export interface SpreadsheetColumnInput {
  columnIndex: number;
  columnLetter: string;
  headerText: string;
  selected: boolean;
  fieldName?: string;
  fieldDescription?: string;
  inputType?: SuggestedInputType;
  options?: string[];
}

export interface BuiltSpreadsheetForm {
  formFields: SpreadsheetFormFieldInput[];
  mapping: SpreadsheetColumnMapping[];
  selectedHeaders: string[];
}

/**
 * Turns the owner's column choices into form fields in sheet order, plus the
 * mapping that write-back uses later. Unselected columns stay in the mapping
 * with a null field id so they can never be written by accident.
 */
export function buildSpreadsheetForm(input: {
  columns: SpreadsheetColumnInput[];
}): BuiltSpreadsheetForm {
  const ordered = [...input.columns].sort(
    (a, b) => a.columnIndex - b.columnIndex,
  );
  const selected = ordered.filter((column) => column.selected);

  if (selected.length === 0) {
    throw new SpreadsheetValidationError(
      "invalid_mapping",
      "Select at least one column to ask about.",
    );
  }

  if (selected.length > 100) {
    throw new SpreadsheetValidationError(
      "invalid_mapping",
      "A form can have at most 100 fields. Uncheck some columns and try again.",
    );
  }

  const formFields: SpreadsheetFormFieldInput[] = [];
  const mapping: SpreadsheetColumnMapping[] = [];
  const seenFieldNames = new Set<string>();
  const seenColumnIndexes = new Set<number>();

  for (const column of ordered) {
    if (seenColumnIndexes.has(column.columnIndex)) {
      throw new SpreadsheetValidationError(
        "invalid_mapping",
        `Column ${columnIndexToLetter(column.columnIndex)} appears more than once. Reload the columns and try again.`,
      );
    }
    seenColumnIndexes.add(column.columnIndex);

    const headerText = normalizeCell(column.headerText);
    if (!headerText) {
      throw new SpreadsheetValidationError(
        "invalid_mapping",
        "Every selected column needs a header name.",
      );
    }

    if (!column.selected) {
      mapping.push({
        columnIndex: column.columnIndex,
        columnLetter: columnIndexToLetter(column.columnIndex),
        headerText,
        selected: false,
        formFieldId: null,
      });
      continue;
    }

    const fieldName = normalizeCell(column.fieldName ?? column.headerText);
    if (!fieldName) {
      throw new SpreadsheetValidationError(
        "invalid_mapping",
        `Column ${columnIndexToLetter(column.columnIndex)} needs a field name.`,
      );
    }

    const fieldNameKey = fieldName.toLowerCase();
    if (seenFieldNames.has(fieldNameKey)) {
      throw new SpreadsheetValidationError(
        "invalid_mapping",
        `The field name "${fieldName}" is used more than once. Give each selected column a unique field name.`,
      );
    }
    seenFieldNames.add(fieldNameKey);

    const inputType = column.inputType ?? "text";
    const fieldDescription = normalizeCell(
      column.fieldDescription ??
        suggestFieldDescription({ header: headerText, sampleValue: null }),
    );

    if (!fieldDescription) {
      throw new SpreadsheetValidationError(
        "invalid_mapping",
        `Add a question instruction for "${fieldName}".`,
      );
    }

    let fieldConfiguration: z.infer<
      typeof insertFormFieldSchema
    >["fieldConfiguration"];
    if (inputType === "multipleChoice") {
      const options = [
        ...new Set(
          (column.options ?? [])
            .map((option) => normalizeCell(option))
            .filter(Boolean),
        ),
      ];
      if (options.length < 2) {
        throw new SpreadsheetValidationError(
          "invalid_mapping",
          `Add at least two choices for "${fieldName}", or change its input type to text.`,
        );
      }
      fieldConfiguration = {
        inputType: "multipleChoice",
        inputConfiguration: {
          options: options.map((value) => ({ value })),
        },
      };
    } else if (inputType === "datePicker") {
      fieldConfiguration = {
        inputType: "datePicker",
        inputConfiguration: {},
      };
    } else {
      fieldConfiguration = {
        inputType: "text",
        inputConfiguration: {},
      };
    }

    formFields.push({
      fieldName,
      fieldDescription,
      fieldConfiguration,
    });

    mapping.push({
      columnIndex: column.columnIndex,
      columnLetter: columnIndexToLetter(column.columnIndex),
      headerText,
      selected: true,
      // Filled after the form fields have ids.
      formFieldId: null,
    });
  }

  return {
    formFields,
    mapping,
    selectedHeaders: selected.map((column) => normalizeCell(column.headerText)),
  };
}

export function attachFieldIdsToMapping(input: {
  mapping: SpreadsheetColumnMapping[];
  fieldIdsInOrder: string[];
}): SpreadsheetColumnMapping[] {
  let selectedIndex = 0;

  return input.mapping.map((entry) => {
    if (!entry.selected) return entry;
    const formFieldId = input.fieldIdsInOrder[selectedIndex];
    selectedIndex++;
    if (!formFieldId) {
      throw new Error(
        "Missing form field id for a selected spreadsheet column",
      );
    }
    return { ...entry, formFieldId };
  });
}

export function buildSpreadsheetFormDefaults(input: {
  formName: string;
  selectedHeaders: string[];
  sourceLabel: string;
}): {
  name: string;
  overview: string;
  welcomeScreenTitle: string;
  welcomeScreenMessage: string;
  welcomeScreenCTALabel: string;
} {
  const name = input.formName.trim();
  const fieldList = input.selectedHeaders.join(", ");

  return {
    name,
    overview: `Collects ${fieldList} from respondents in a conversation. Responses are written to ${input.sourceLabel}.`,
    welcomeScreenTitle: `Welcome to ${name}`,
    welcomeScreenMessage: "Answer a few questions and we will be in touch.",
    welcomeScreenCTALabel: "Start",
  };
}
