export const SPREADSHEET_SOURCE_TYPES = [
  "google_sheet",
  "excel_upload",
] as const;

export type SpreadsheetSourceType = (typeof SPREADSHEET_SOURCE_TYPES)[number];

export const SPREADSHEET_SYNC_STATUSES = [
  "pending",
  "success",
  "failed",
] as const;

export type SpreadsheetSyncStatus = (typeof SPREADSHEET_SYNC_STATUSES)[number];

/**
 * One row in the sheet for each form field that was created from a column.
 *
 * `columnIndex` is zero-based and `columnLetter` is the spreadsheet letter for
 * the same column (A, B, C...). Both are stored so a write can be checked even
 * if the header text changes. `formFieldId` is only set for selected columns;
 * unselected columns are kept so we know they must never be written.
 */
export interface SpreadsheetColumnMapping {
  columnIndex: number;
  columnLetter: string;
  headerText: string;
  selected: boolean;
  formFieldId: string | null;
}
