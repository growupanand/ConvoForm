export type CsvColumn = {
  label: string;
  key: string;
};

function toCsvText(value: unknown) {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (value instanceof Date) return value.toISOString();
  return JSON.stringify(value);
}

/** Digits and phone punctuation only. It can't name a function or a cell. */
const PLAIN_NUMBER = /^[+-]?[\d\s().-]+$/;

/**
 * Spreadsheet apps run a cell that starts with one of these characters as a
 * formula. A leading apostrophe makes them show it as text.
 */
function neutralizeFormula(text: string) {
  return /^\s*[=+\-@\t\r]/.test(text) && !PLAIN_NUMBER.test(text)
    ? `'${text}`
    : text;
}

/**
 * Serializes rows to RFC 4180-style CSV. Every cell is quoted and embedded
 * quotes are doubled, which keeps JSON strings (repeatable groups) inside one
 * cell instead of splitting them across columns.
 */
export function serializeCsv(
  headers: CsvColumn[],
  rows: Array<Record<string, unknown>>,
) {
  const escapeCell = (value: unknown) =>
    `"${neutralizeFormula(toCsvText(value)).replace(/"/g, '""')}"`;

  return [
    headers.map((header) => escapeCell(header.label)).join(","),
    ...rows.map((row) =>
      headers.map((header) => escapeCell(row[header.key])).join(","),
    ),
  ].join("\r\n");
}

export function downloadCsv({
  filename,
  headers,
  rows,
}: {
  filename: string;
  headers: CsvColumn[];
  rows: Array<Record<string, unknown>>;
}) {
  const csv = serializeCsv(headers, rows);
  const blob = new Blob(["\uFEFF", csv], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser time to start the download before releasing the blob.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
