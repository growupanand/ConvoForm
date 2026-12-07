import {
  type SpreadsheetColumnMapping,
  normalizeHiddenFieldName,
} from "@convoform/db/src/schema";

export interface SpreadsheetTrackingColumn {
  columnIndex: number;
  headerText: string;
  hiddenFieldName: string;
}

/**
 * Spreadsheet columns named after a form's declared hidden fields are written
 * from the submission metadata instead of being asked as questions. They are
 * normally left unselected by the spreadsheet import suggestion.
 */
export function resolveTrackingColumns(input: {
  mapping: SpreadsheetColumnMapping[];
  hiddenFields?: readonly string[] | null;
}): SpreadsheetTrackingColumn[] {
  if (!input.hiddenFields?.length) {
    return [];
  }

  const hiddenFieldByNormalizedName = new Map(
    input.hiddenFields.map((name) => [normalizeHiddenFieldName(name), name]),
  );

  return input.mapping.flatMap((entry) => {
    if (entry.selected) {
      return [];
    }

    const hiddenFieldName = hiddenFieldByNormalizedName.get(
      normalizeHiddenFieldName(entry.headerText),
    );

    if (!hiddenFieldName) {
      return [];
    }

    return [
      {
        columnIndex: entry.columnIndex,
        headerText: entry.headerText,
        hiddenFieldName,
      },
    ];
  });
}

/** Row key used to carry a tracking value through Excel row building. */
export function getTrackingValueKey(columnIndex: number): string {
  return `tracking:${columnIndex}`;
}
