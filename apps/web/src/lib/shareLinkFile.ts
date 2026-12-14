import { parseDelimitedText, tableFromMatrix } from "./shareLinkParser";
import {
  MAX_SHARE_LINK_COLUMNS,
  MAX_SHARE_LINK_FILE_BYTES,
  MAX_SHARE_LINK_ROWS,
  SHARE_LINK_COLUMN_LIMIT_MESSAGE,
  SHARE_LINK_ROW_LIMIT_MESSAGE,
  ShareLinkFileError,
  type ShareLinkTable,
} from "./shareLinks";

const XLSX_MIME_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/**
 * Reads a CSV, TSV or xlsx upload entirely in the browser. The file is never
 * uploaded or stored; only generated links leave the page.
 */
export async function readShareLinkFile(file: File): Promise<ShareLinkTable> {
  if (file.size === 0) {
    throw new ShareLinkFileError("This file is empty.");
  }

  if (file.size > MAX_SHARE_LINK_FILE_BYTES) {
    throw new ShareLinkFileError(
      `Keep the file under ${MAX_SHARE_LINK_FILE_BYTES / (1024 * 1024)} MB.`,
    );
  }

  const extension = getExtension(file.name);

  if (extension === "xlsx" || file.type === XLSX_MIME_TYPE) {
    return tableFromMatrix(await readExcelMatrix(file));
  }

  if (
    extension === "csv" ||
    extension === "tsv" ||
    extension === "txt" ||
    file.type === "text/csv" ||
    file.type === "text/tab-separated-values" ||
    file.type === "text/plain"
  ) {
    const isTabSeparated =
      extension === "tsv" || file.type === "text/tab-separated-values";
    return tableFromMatrix(
      parseDelimitedText(
        await readTextFile(file),
        isTabSeparated ? { delimiter: "\t" } : undefined,
      ),
    );
  }

  if (extension === "xls") {
    throw new ShareLinkFileError(
      "Old .xls files are not supported. Save the file as .xlsx or .csv.",
    );
  }

  throw new ShareLinkFileError("Upload a .csv, .tsv or .xlsx file.");
}

/**
 * ExcelJS `cell.text` is `String(cell.value)`, which turns a date cell into a
 * timezone-dependent JS date string. Date cells are calendar dates.
 */
function cellText(cell: { value: unknown; text?: string }): string {
  const value = cell.value;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? ""
      : value.toISOString().slice(0, 10);
  }
  return cell.text ?? "";
}

async function readExcelMatrix(file: File): Promise<string[][]> {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();

  try {
    // The browser build accepts an ArrayBuffer even though the typings say
    // Buffer, because those typings describe the Node entry point.
    const data = (await file.arrayBuffer()) as unknown as Parameters<
      typeof workbook.xlsx.load
    >[0];
    await workbook.xlsx.load(data);
  } catch {
    throw new ShareLinkFileError(
      "We could not read this Excel file. Save it as .xlsx and try again.",
    );
  }

  const worksheet = workbook.worksheets[0];

  if (!worksheet) {
    throw new ShareLinkFileError("This workbook has no sheets.");
  }

  if (worksheet.actualRowCount > MAX_SHARE_LINK_ROWS + 1) {
    throw new ShareLinkFileError(SHARE_LINK_ROW_LIMIT_MESSAGE);
  }

  const matrix: string[][] = [];

  worksheet.eachRow({ includeEmpty: false }, (row) => {
    if (row.cellCount > MAX_SHARE_LINK_COLUMNS) {
      throw new ShareLinkFileError(SHARE_LINK_COLUMN_LIMIT_MESSAGE);
    }

    const values: string[] = [];
    for (let column = 1; column <= row.cellCount; column++) {
      values.push(cellText(row.getCell(column)));
    }
    matrix.push(values);
  });

  return matrix;
}

/**
 * Excel on Windows can export CSV as UTF-16LE, so decode the BOM instead of
 * assuming UTF-8. `TextDecoder` removes a UTF-8 BOM on its own.
 */
async function readTextFile(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(buffer);
  }

  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder("utf-16be").decode(buffer);
  }

  return new TextDecoder("utf-8").decode(buffer);
}

function getExtension(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot === -1 ? "" : fileName.slice(dot + 1).toLowerCase();
}
