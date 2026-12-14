import {
  MAX_SHARE_LINK_COLUMNS,
  MAX_SHARE_LINK_ROWS,
  SHARE_LINK_COLUMN_LIMIT_MESSAGE,
  SHARE_LINK_ROW_LIMIT_MESSAGE,
  ShareLinkFileError,
  type ShareLinkTable,
} from "./shareLinks";

const DELIMITERS = [",", "\t", ";"] as const;
type Delimiter = (typeof DELIMITERS)[number];

/**
 * Reads the uploaded CSV/TSV with a small RFC 4180-style parser. The delimiter
 * is detected from the first line so files exported by Excel and Google Sheets
 * both work without asking the owner to pick one. Callers that know the file is
 * tab-separated pass the delimiter explicitly, because a TSV field may contain
 * unquoted commas.
 */
export function parseDelimitedText(
  text: string,
  options: { delimiter?: "," | "\t" | ";" } = {},
): string[][] {
  const source = text.replace(/^\uFEFF/, "");
  const delimiter = options.delimiter ?? detectDelimiter(source);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let index = 0; index < source.length; index++) {
    const character = source[index];

    if (inQuotes) {
      if (character === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += character;
      }
      continue;
    }

    if (character === '"' && cell.trim() === "") {
      inQuotes = true;
      cell = "";
      continue;
    }

    if (character === delimiter) {
      row.push(cell);
      cell = "";
      continue;
    }

    if (character === "\n" || character === "\r") {
      if (character === "\r" && source[index + 1] === "\n") {
        index++;
      }
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      continue;
    }

    cell += character;
  }

  if (inQuotes) {
    throw new ShareLinkFileError(
      "This file has an unclosed quote. Open it in Excel or Sheets, export it again, and re-upload.",
    );
  }

  row.push(cell);
  rows.push(row);

  while (
    rows.length > 0 &&
    rows[rows.length - 1]?.every((value) => value === "")
  ) {
    rows.pop();
  }

  return rows;
}

/**
 * Turns a parsed CSV or Excel sheet into headers plus data rows. Fully blank
 * rows are dropped. Trailing columns are ignored only when both their header
 * and every data cell are empty; data under a blank header is kept.
 */
export function tableFromMatrix(matrix: string[][]): ShareLinkTable {
  const rows = matrix.filter((row) => row.some((cell) => cell.trim() !== ""));

  if (rows.length === 0) {
    throw new ShareLinkFileError(
      "This file is empty. Add a header row and one row per link.",
    );
  }

  const headerRow = rows[0] ?? [];
  const dataRows = rows.slice(1);
  let width = Math.max(headerRow.length, ...dataRows.map((row) => row.length));

  while (
    width > 0 &&
    (headerRow[width - 1] ?? "").trim() === "" &&
    dataRows.every((row) => (row[width - 1] ?? "").trim() === "")
  ) {
    width--;
  }

  if (width > MAX_SHARE_LINK_COLUMNS) {
    throw new ShareLinkFileError(SHARE_LINK_COLUMN_LIMIT_MESSAGE);
  }

  if (dataRows.length === 0) {
    throw new ShareLinkFileError(
      "This file has no data rows. Add one row per link and try again.",
    );
  }

  if (dataRows.length > MAX_SHARE_LINK_ROWS) {
    throw new ShareLinkFileError(SHARE_LINK_ROW_LIMIT_MESSAGE);
  }

  return {
    headers: Array.from(
      { length: width },
      (_value, index) => headerRow[index] ?? "",
    ),
    rows: dataRows,
  };
}

function detectDelimiter(source: string): Delimiter {
  const counts = new Map<Delimiter, number>(
    DELIMITERS.map((delimiter) => [delimiter, 0]),
  );
  let inQuotes = false;

  for (let index = 0; index < source.length; index++) {
    const character = source[index];

    if (character === '"') {
      inQuotes = !inQuotes;
      continue;
    }

    if (inQuotes) {
      continue;
    }

    if (character === "\n" || character === "\r") {
      break;
    }

    if (DELIMITERS.includes(character as Delimiter)) {
      const delimiter = character as Delimiter;
      counts.set(delimiter, (counts.get(delimiter) ?? 0) + 1);
    }
  }

  let detected: Delimiter = ",";
  let highest = 0;

  for (const delimiter of DELIMITERS) {
    const count = counts.get(delimiter) ?? 0;
    if (count > highest) {
      detected = delimiter;
      highest = count;
    }
  }

  return detected;
}
