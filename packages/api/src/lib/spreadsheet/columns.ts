import type { SpreadsheetColumn, SuggestedInputType } from "./types";
import { SpreadsheetValidationError } from "./types";

const MAX_SAMPLE_ROWS = 5;
const MAX_HEADER_SCAN_ROWS = 10;

const INTERNAL_HEADER_PATTERNS = [
  /^(?:id|.*[_\s-]id|#|sr\.?\s*no\.?|s\.?\s*no\.?|serial(?:\s*(?:no|number))?)$/i,
  /^(?:timestamp|created(?:\s*(?:at|on|date))?|updated(?:\s*(?:at|on|date))?|submitted(?:\s*(?:at|on))?|date\s*created)$/i,
  /^(?:status|stage|state|pipeline|counselor|counsellor|owner|assigned(?:\s*to)?|handler|agent|staff)$/i,
  /^(?:source|channel|utm.*|campaign|medium|referrer)$/i,
  /^(?:notes?|remarks?|comments?|internal.*|follow[-\s]?up.*|last\s*contact|next\s*action)$/i,
  /^(?:paid|invoice|fee|payment|amount\s*paid|balance|receipt)$/i,
];

const INTERNAL_HEADER_CONTAINS =
  /\b(?:counselor|counsellor|owner|assigned|handler|staff|agent|notes?|remarks?|comments?|internal|follow[-\s]?up|pipeline|utm|timestamp)\b/i;

const RESPONDENT_HEADER_PATTERNS = [
  /\bname\b/i,
  /\bemail\b|\be-mail\b/i,
  /\bphone\b|\bmobile\b|\bwhatsapp\b|\bcontact\b/i,
  /\bcountry\b|\bcity\b|\bstate\b|\baddress\b|\bnationality\b/i,
  /\bintake\b|\bsemester\b|\bterm\b/i,
  /\bbudget\b|\bfunding\b|\bloan\b|\bscholarship\b/i,
  /\bscore\b|\bgpa\b|\bgrade\b|\bpercentage\b|\bmarks?\b|\bielts\b|\btoefl\b|\bgre\b|\bsat\b/i,
  /\bpreferred\b|\bcourse\b|\bprogram\b|\buniversity\b|\bcollege\b|\bdegree\b|\bqualification\b|\blevel\b/i,
  /\bdob\b|\bbirth\b|\bage\b|\bgender\b/i,
  /\bpassport\b|\bvisa\b/i,
  /\bmessage\b|\bquestion\b|\binterest\b|\bexperience\b|\bgoal\b|\bplan\b|\btimeline\b|\bduration\b/i,
  /\btest\b|\blanguage\b|\beducation\b|\bwork\b/i,
];

const MULTI_CHOICE_HEADER_PATTERNS =
  /\bgender\b|\bintake\b|\bpreferred\b|\blevel\b|\bqualification\b|\bmode\b|\bcategory\b|\btype\b|\binterest\b/i;

const DATE_HEADER_PATTERNS =
  /\bdate\b|\bdob\b|\bbirth\b|\bdeadline\b|\bappointment\b|\bwhen\b/i;

const DATE_VALUE_PATTERN =
  /^(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{2,4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2},?\s+\d{2,4})$/i;

export function normalizeCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

export function isBlankRow(row: string[]): boolean {
  return row.every((cell) => cell.trim() === "");
}

/**
 * Picks the first non-empty row as the default header and offers other
 * non-empty rows in the scan window as candidates the owner can choose.
 */
export function detectHeaderRow(rows: string[][]): {
  headerRow: number;
  candidates: number[];
} {
  const scanned = rows.slice(0, MAX_HEADER_SCAN_ROWS);
  const candidates: number[] = [];

  for (let index = 0; index < scanned.length; index++) {
    const row = scanned[index] ?? [];
    const nonEmptyCount = row.filter((cell) => cell.trim() !== "").length;
    if (nonEmptyCount === 0) continue;

    const hasDataBelow = scanned
      .slice(index + 1)
      .some((below) => !isBlankRow(below));
    if (nonEmptyCount >= 2 && hasDataBelow) {
      candidates.push(index + 1);
    }
  }

  const firstNonEmpty = scanned.findIndex((row) => !isBlankRow(row));

  return {
    headerRow: firstNonEmpty >= 0 ? firstNonEmpty + 1 : 1,
    candidates:
      candidates.length > 0
        ? candidates
        : firstNonEmpty >= 0
          ? [firstNonEmpty + 1]
          : [],
  };
}

export function detectInputType(input: {
  header: string;
  sampleValues: string[];
}): {
  inputType: SuggestedInputType;
  options: string[];
} {
  const samples = uniqueNonEmpty(input.sampleValues);
  const dateMatches = samples.filter((value) =>
    DATE_VALUE_PATTERN.test(value.trim()),
  ).length;
  const looksLikeDate =
    samples.length > 0 && dateMatches / samples.length >= 0.6;

  if (
    looksLikeDate &&
    (DATE_HEADER_PATTERNS.test(input.header) || dateMatches === samples.length)
  ) {
    return { inputType: "datePicker", options: [] };
  }

  if (
    MULTI_CHOICE_HEADER_PATTERNS.test(input.header) &&
    samples.length >= 2 &&
    samples.length <= 6
  ) {
    return { inputType: "multipleChoice", options: samples };
  }

  return { inputType: "text", options: [] };
}

export function suggestColumnSelected(input: {
  header: string;
  isFormula: boolean;
}): boolean {
  if (input.isFormula) return false;
  if (INTERNAL_HEADER_CONTAINS.test(input.header)) {
    return false;
  }
  if (INTERNAL_HEADER_PATTERNS.some((pattern) => pattern.test(input.header))) {
    return false;
  }
  return RESPONDENT_HEADER_PATTERNS.some((pattern) =>
    pattern.test(input.header),
  );
}

export function suggestFieldDescription(input: {
  header: string;
  sampleValue: string | null;
}): string {
  const header = input.header.trim();
  const lower = header.toLowerCase();
  if (header.endsWith("?")) {
    return header;
  }
  if (input.sampleValue) {
    return `Ask the respondent for their ${lower}. For example: ${input.sampleValue}`;
  }
  return `Ask the respondent for their ${lower}.`;
}

export function buildSpreadsheetColumns(input: {
  header: string[];
  sampleRows: string[][];
  formulaColumns?: Set<number>;
}): SpreadsheetColumn[] {
  const width = getColumnWidth(input.header, input.sampleRows);
  const columns: SpreadsheetColumn[] = [];

  for (let columnIndex = 0; columnIndex < width; columnIndex++) {
    const headerText = normalizeCell(input.header[columnIndex]);
    if (!headerText) continue;

    const sampleValues = input.sampleRows
      .map((row) => normalizeCell(row[columnIndex]))
      .filter((value) => value !== "")
      .slice(0, MAX_SAMPLE_ROWS);
    const isFormula = input.formulaColumns?.has(columnIndex) ?? false;
    const suggestion = detectInputType({ header: headerText, sampleValues });

    columns.push({
      columnIndex,
      columnLetter: columnIndexToLetter(columnIndex),
      headerText,
      sampleValues,
      sampleValue: sampleValues[0] ?? null,
      isFormula,
      suggestedInputType: suggestion.inputType,
      suggestedOptions: suggestion.options,
      suggestedSelected: suggestColumnSelected({
        header: headerText,
        isFormula,
      }),
    });
  }

  return columns;
}

export function assertValidHeaderRow(input: {
  header: string[];
  allRowsEmpty: boolean;
}): void {
  if (input.allRowsEmpty) {
    throw new SpreadsheetValidationError(
      "no_header_row",
      "No header row was found. Add column names to the first row of the spreadsheet.",
    );
  }

  const entries = input.header
    .map((cell, index) => ({ cell: normalizeCell(cell), index }))
    .filter((entry) => entry.cell !== "");

  if (entries.length === 0) {
    throw new SpreadsheetValidationError(
      "empty_header_row",
      "The selected header row is empty. Choose a row that contains column names.",
    );
  }

  const seen = new Map<string, { header: string; columnIndex: number }>();
  for (const entry of entries) {
    if (entry.cell.length > 500) {
      throw new SpreadsheetValidationError(
        "invalid_mapping",
        `The header in column ${columnIndexToLetter(entry.index)} is too long. Keep column headers under 500 characters.`,
      );
    }

    const key = entry.cell.toLowerCase();
    const existing = seen.get(key);
    if (existing) {
      throw new SpreadsheetValidationError(
        "duplicate_headers",
        `Duplicate column header "${entry.cell}" in columns ${columnIndexToLetter(existing.columnIndex)} and ${columnIndexToLetter(entry.index)}. Make every column header unique.`,
      );
    }
    seen.set(key, { header: entry.cell, columnIndex: entry.index });
  }
}

/**
 * Re-checks the headers right before a form is created, so a sheet edited
 * between preview and submit cannot be wired to the wrong columns.
 */
export function assertSpreadsheetHeaderMatches(input: {
  columns: Array<{
    columnIndex: number;
    headerText: string;
    selected: boolean;
  }>;
  actualHeader: string[];
}): void {
  const mismatches: string[] = [];

  for (const column of input.columns) {
    if (!column.selected) continue;
    const actual = normalizeCell(input.actualHeader[column.columnIndex]);
    const expected = normalizeCell(column.headerText);
    if (actual !== expected) {
      mismatches.push(
        `${columnIndexToLetter(column.columnIndex)} is now "${actual || "(empty)"}" but was "${expected}"`,
      );
    }
  }

  if (mismatches.length > 0) {
    throw new SpreadsheetValidationError(
      "invalid_mapping",
      `The spreadsheet changed since you reviewed it (${mismatches.join("; ")}). Reload the columns and try again.`,
    );
  }
}

export function assertHeaderRowNotMerged(input: {
  headerRow: number;
  merges: Array<{
    startRowIndex: number;
    endRowIndex: number;
  }>;
}): void {
  const headerRowIndex = input.headerRow - 1;
  const merged = input.merges.some(
    (merge) =>
      merge.startRowIndex <= headerRowIndex &&
      merge.endRowIndex > headerRowIndex,
  );

  assertHeaderNotMerged(input.headerRow, merged);
}

export function assertHeaderNotMerged(
  headerRow: number,
  merged: boolean,
): void {
  if (!merged) return;

  throw new SpreadsheetValidationError(
    "merged_header",
    `Row ${headerRow} contains merged cells. Unmerge the header cells so every column has one name, then try again.`,
  );
}

function getColumnWidth(header: string[], sampleRows: string[][]): number {
  const widestSample = sampleRows.reduce(
    (widest, row) => Math.max(widest, row.length),
    0,
  );
  let width = Math.max(header.length, widestSample);

  while (width > 0 && normalizeCell(header[width - 1]) === "") {
    width--;
  }

  return width;
}

function uniqueNonEmpty(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

export function columnIndexToLetter(index: number): string {
  let remaining = index;
  let letters = "";
  while (remaining >= 0) {
    letters = String.fromCharCode(65 + (remaining % 26)) + letters;
    remaining = Math.floor(remaining / 26) - 1;
  }
  return letters;
}
