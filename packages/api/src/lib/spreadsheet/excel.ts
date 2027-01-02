import ExcelJS from "exceljs";

import type { SpreadsheetColumnMapping } from "@convoform/db/src/schema";
import {
  assertHeaderNotMerged,
  assertValidHeaderRow,
  buildSpreadsheetColumns,
  detectHeaderRow,
  normalizeCell,
} from "./columns";
import type { SpreadsheetColumn, SpreadsheetTab } from "./types";
import { SpreadsheetValidationError } from "./types";
import { isXlsxWithinLimits } from "./xlsxLimits";

const SAMPLE_ROWS_BELOW_HEADER = 5;
const MAX_HEADER_ROW = 100;
const MAX_COLUMNS = 200;

export async function loadExcelWorkbook(
  buffer: Buffer,
): Promise<ExcelJS.Workbook> {
  if (!isXlsxWithinLimits(buffer)) {
    throw new SpreadsheetValidationError(
      "invalid_file",
      "This file is damaged or has too much data. Upload a smaller .xlsx file with only the header row and a few sample rows.",
    );
  }

  const workbook = new ExcelJS.Workbook();
  // ExcelJS parses values only. Macros are never executed, and only `.xlsx`
  // files are accepted by the router.
  try {
    await workbook.xlsx.load(
      buffer as unknown as Parameters<ExcelJS.Workbook["xlsx"]["load"]>[0],
    );
  } catch {
    throw new SpreadsheetValidationError(
      "invalid_file",
      "We could not read this file. Upload a valid .xlsx spreadsheet.",
    );
  }
  return workbook;
}

export async function parseExcelForPreview(input: {
  buffer: Buffer;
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
  const workbook = await loadExcelWorkbook(input.buffer);
  const worksheets = getWorksheetsInOrder(workbook);

  const firstWorksheet = worksheets[0];
  if (!firstWorksheet) {
    throw new SpreadsheetValidationError(
      "invalid_file",
      "This workbook has no sheets. Add a sheet with a header row and try again.",
    );
  }

  const selectedTab = input.tabName ?? firstWorksheet.name;
  const worksheet = workbook.getWorksheet(selectedTab);

  if (!worksheet) {
    throw new SpreadsheetValidationError(
      "invalid_file",
      `The tab "${selectedTab}" was not found in this workbook.`,
    );
  }

  const scanRowCount = Math.min(
    worksheet.rowCount,
    MAX_HEADER_ROW + SAMPLE_ROWS_BELOW_HEADER,
  );
  const rows: string[][] = [];
  for (let rowNumber = 1; rowNumber <= scanRowCount; rowNumber++) {
    rows.push(readExcelRow(worksheet, rowNumber));
  }

  const detection = detectHeaderRow(rows);
  const headerRow = clampHeaderRow(input.headerRow ?? detection.headerRow);

  const header = rows[headerRow - 1] ?? [];
  const allRowsEmpty = rows.every((row) => row.every((cell) => !cell));
  assertValidHeaderRow({ header, allRowsEmpty });

  assertHeaderNotMerged(
    headerRow,
    headerHasMergedCells(worksheet, headerRow, header.length),
  );

  const sampleRows: string[][] = [];
  const formulaColumns = new Set<number>();

  for (let offset = 1; offset <= SAMPLE_ROWS_BELOW_HEADER; offset++) {
    const rowNumber = headerRow + offset;
    const row = rows[rowNumber - 1] ?? readExcelRow(worksheet, rowNumber);
    sampleRows.push(row);

    const worksheetRow = worksheet.getRow(rowNumber);
    for (let columnIndex = 0; columnIndex < header.length; columnIndex++) {
      const cell = worksheetRow.getCell(columnIndex + 1);
      if (cell.formula || cell.type === ExcelJS.ValueType.Formula) {
        formulaColumns.add(columnIndex);
      }
    }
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
    tabs: worksheets.map((sheet, index) => ({
      title: sheet.name,
      index,
    })),
    selectedTab,
    detectedHeaderRow: detection.headerRow,
    headerRowCandidates: detection.candidates,
    columns,
    warnings: [],
  };
}

export async function buildFilledExcel(input: {
  buffer: Buffer;
  tabName: string;
  headerRow: number;
  mapping: SpreadsheetColumnMapping[];
  rows: Array<Record<string, string>>;
  /** Hidden-field columns written from tracking metadata. */
  trackingColumns?: Array<{ columnIndex: number; valueKey: string }>;
}): Promise<Buffer> {
  const workbook = await loadExcelWorkbook(input.buffer);
  const worksheet = workbook.getWorksheet(input.tabName);

  if (!worksheet) {
    throw new SpreadsheetValidationError(
      "invalid_file",
      `The tab "${input.tabName}" was not found in the uploaded workbook.`,
    );
  }

  const selectedEntries = input.mapping.filter(
    (entry): entry is SpreadsheetColumnMapping & { formFieldId: string } =>
      entry.selected && Boolean(entry.formFieldId),
  );
  const trackingColumns = input.trackingColumns ?? [];
  let nextRow = Math.max(worksheet.rowCount, input.headerRow) + 1;

  for (const rowValues of input.rows) {
    const row = worksheet.getRow(nextRow);
    for (const entry of selectedEntries) {
      const value = rowValues[entry.formFieldId];
      if (value === undefined || value === null || value === "") continue;
      row.getCell(entry.columnIndex + 1).value = value;
    }
    for (const entry of trackingColumns) {
      const value = rowValues[entry.valueKey];
      if (value === undefined || value === null || value === "") continue;
      row.getCell(entry.columnIndex + 1).value = value;
    }
    row.commit();
    nextRow++;
  }

  const output = await workbook.xlsx.writeBuffer();
  return Buffer.from(output);
}

function getWorksheetsInOrder(workbook: ExcelJS.Workbook): ExcelJS.Worksheet[] {
  const worksheets: ExcelJS.Worksheet[] = [];
  workbook.eachSheet((worksheet) => {
    worksheets.push(worksheet);
  });
  return worksheets;
}

function readExcelRow(
  worksheet: ExcelJS.Worksheet,
  rowNumber: number,
): string[] {
  const row = worksheet.getRow(rowNumber);
  const values: string[] = [];

  for (
    let columnNumber = 1;
    columnNumber <= Math.min(row.cellCount, MAX_COLUMNS);
    columnNumber++
  ) {
    values.push(normalizeCell(row.getCell(columnNumber).text));
  }

  return values;
}

function headerHasMergedCells(
  worksheet: ExcelJS.Worksheet,
  headerRow: number,
  width: number,
): boolean {
  const row = worksheet.getRow(headerRow);
  const columnCount = Math.min(Math.max(width, row.cellCount), MAX_COLUMNS);

  for (let columnNumber = 1; columnNumber <= columnCount; columnNumber++) {
    if (row.getCell(columnNumber).isMerged) {
      return true;
    }
  }

  return false;
}

function clampHeaderRow(headerRow: number): number {
  if (!Number.isInteger(headerRow) || headerRow < 1) return 1;
  return Math.min(headerRow, MAX_HEADER_ROW);
}
