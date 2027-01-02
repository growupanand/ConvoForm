import type { SpreadsheetColumnMapping } from "@convoform/db/src/schema";
import {
  type GoogleSheetsClient,
  columnIndexToLetter,
} from "@convoform/integration";

import { PublicError } from "../publicError";
import {
  assertHeaderRowNotMerged,
  assertValidHeaderRow,
  buildSpreadsheetColumns,
  detectHeaderRow,
  normalizeCell,
} from "./columns";
import type { SpreadsheetTrackingColumn } from "./tracking";
import type { SpreadsheetColumn, SpreadsheetTab } from "./types";
import { SpreadsheetValidationError } from "./types";

const HEADER_SCAN_ROWS = 10;
const SAMPLE_ROWS_BELOW_HEADER = 5;
const MAX_HEADER_ROW = 100;
const MAX_COLUMNS = 100;

export async function parseGoogleSheetForPreview(input: {
  client: GoogleSheetsClient;
  spreadsheetId: string;
  tabName?: string;
  headerRow?: number;
}): Promise<{
  tabs: SpreadsheetTab[];
  selectedTab: string;
  detectedHeaderRow: number;
  headerRowCandidates: number[];
  columns: SpreadsheetColumn[];
  warnings: string[];
}> {
  const metadata = await input.client.getMetadata(input.spreadsheetId);

  const firstTab = metadata.tabs[0];
  if (!firstTab) {
    throw new SpreadsheetValidationError(
      "invalid_file",
      "This Google Sheet has no tabs. Add a tab with a header row and try again.",
    );
  }

  const selectedTab = input.tabName ?? firstTab.title;
  const tab = metadata.tabs.find(
    (candidate) => candidate.title === selectedTab,
  );

  if (!tab) {
    throw new SpreadsheetValidationError(
      "invalid_file",
      `The tab "${selectedTab}" was not found in this Google Sheet.`,
    );
  }

  const lastColumn = columnIndexToLetter(
    Math.min(tab.columnCount ?? 26, MAX_COLUMNS) - 1,
  );
  const scanEndRow = Math.min(
    MAX_HEADER_ROW + SAMPLE_ROWS_BELOW_HEADER,
    tab.rowCount && tab.rowCount > 0
      ? tab.rowCount
      : MAX_HEADER_ROW + SAMPLE_ROWS_BELOW_HEADER,
  );

  const rows = await input.client.readRows({
    spreadsheetId: input.spreadsheetId,
    tabTitle: tab.title,
    startRow: 1,
    endRow: scanEndRow,
    lastColumn,
  });

  const detection = detectHeaderRow(rows.slice(0, HEADER_SCAN_ROWS));
  const headerRow = clampHeaderRow(input.headerRow ?? detection.headerRow);

  const header = rows[headerRow - 1] ?? [];
  const allRowsEmpty = rows.every((row) => row.every((cell) => !cell));
  assertValidHeaderRow({ header, allRowsEmpty });
  assertHeaderRowNotMerged({ headerRow, merges: tab.merges });

  const sampleRows = rows.slice(
    headerRow,
    headerRow + SAMPLE_ROWS_BELOW_HEADER,
  );

  const formulaColumns = new Set<number>();
  try {
    const formulaRows = await input.client.readRows({
      spreadsheetId: input.spreadsheetId,
      tabTitle: tab.title,
      startRow: headerRow + 1,
      endRow: headerRow + SAMPLE_ROWS_BELOW_HEADER,
      lastColumn,
      valueRenderOption: "FORMULA",
    });

    for (const row of formulaRows) {
      row.forEach((cell, columnIndex) => {
        if (cell.trim().startsWith("=")) {
          formulaColumns.add(columnIndex);
        }
      });
    }
  } catch {
    // Formula detection is only used to leave computed columns unchecked.
    // A read failure here should not block the preview.
  }

  const columns = buildSpreadsheetColumns({
    header,
    sampleRows,
    formulaColumns,
  });

  if (columns.length === 0) {
    throw new SpreadsheetValidationError(
      "empty_header_row",
      "The header row has no column names. Add a name to each column you want to ask about.",
    );
  }

  return {
    tabs: metadata.tabs.map(({ title, index, sheetId }) => ({
      title,
      index,
      sheetId,
    })),
    selectedTab: tab.title,
    detectedHeaderRow: detection.headerRow,
    headerRowCandidates: detection.candidates,
    columns,
    warnings: [],
  };
}

/**
 * Appends one row for a finished conversation, matching answers to the saved
 * columns only. It checks the header row first and refuses to guess when a
 * header changed. It never writes headers or creates a spreadsheet.
 */
export async function appendGoogleSheetRow(input: {
  client: GoogleSheetsClient;
  spreadsheetId: string;
  tabTitle: string;
  headerRow: number;
  mapping: SpreadsheetColumnMapping[];
  answerByFieldId: Record<string, string>;
  /** Hidden-field columns written from submission metadata. */
  trackingColumns?: Array<SpreadsheetTrackingColumn & { value: string }>;
}): Promise<void> {
  const selected = input.mapping.filter(
    (entry): entry is SpreadsheetColumnMapping & { formFieldId: string } =>
      entry.selected && Boolean(entry.formFieldId),
  );
  const trackingColumns = input.trackingColumns ?? [];

  if (selected.length === 0 && trackingColumns.length === 0) {
    throw new PublicError("No columns are mapped to this form.");
  }

  const lastColumnIndex = Math.max(
    ...selected.map((entry) => entry.columnIndex),
    ...trackingColumns.map((entry) => entry.columnIndex),
  );
  const lastColumn = columnIndexToLetter(lastColumnIndex);

  const headerRows = await input.client.readRows({
    spreadsheetId: input.spreadsheetId,
    tabTitle: input.tabTitle,
    startRow: input.headerRow,
    endRow: input.headerRow,
    lastColumn,
  });
  const actualHeader = headerRows[0] ?? [];

  const mismatches: string[] = [];
  for (const entry of selected) {
    const actual = normalizeCell(actualHeader[entry.columnIndex]);
    if (actual !== entry.headerText.trim()) {
      mismatches.push(
        `column ${entry.columnLetter} is now "${actual || "(empty)"}" but was "${entry.headerText}"`,
      );
    }
  }
  for (const entry of trackingColumns) {
    const actual = normalizeCell(actualHeader[entry.columnIndex]);
    if (actual !== entry.headerText.trim()) {
      mismatches.push(
        `column ${columnIndexToLetter(entry.columnIndex)} is now "${actual || "(empty)"}" but was "${entry.headerText}"`,
      );
    }
  }

  if (mismatches.length > 0) {
    throw new PublicError(
      `Writing stopped because the sheet header changed: ${mismatches.join("; ")}. Restore the original header, then retry.`,
    );
  }

  const row = new Array<string>(lastColumnIndex + 1).fill("");
  for (const entry of selected) {
    row[entry.columnIndex] = input.answerByFieldId[entry.formFieldId] ?? "";
  }
  for (const entry of trackingColumns) {
    row[entry.columnIndex] = entry.value;
  }

  await input.client.appendRow({
    spreadsheetId: input.spreadsheetId,
    tabTitle: input.tabTitle,
    values: row,
  });
}

function clampHeaderRow(headerRow: number): number {
  if (!Number.isInteger(headerRow) || headerRow < 1) return 1;
  return Math.min(headerRow, MAX_HEADER_ROW);
}
