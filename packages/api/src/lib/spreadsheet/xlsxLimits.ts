import { inflateRawSync } from "node:zlib";

/** Far above a real form spreadsheet, and small enough to parse safely. */
export const XLSX_LIMITS = {
  /** Files inside the archive. */
  entries: 2_000,
  /** Total size once unpacked. */
  unpackedBytes: 40 * 1024 * 1024,
  cells: 300_000,
  /** Cells covered by merged ranges. The parser creates every one of them. */
  mergedCells: 200_000,
  /** Cells covered by drop-downs and other input rules, often whole columns. */
  validatedCells: 8_000_000,
  /** Cells covered by named ranges. */
  namedCells: 2_000_000,
};

const END_OF_DIRECTORY = 0x06054b50;
const DIRECTORY_ENTRY = 0x02014b50;
const LOCAL_ENTRY = 0x04034b50;

const MAX_ROWS = 1_048_576;
const MAX_COLUMNS = 16_384;

/**
 * Checks what an `.xlsx` file holds before the real parser opens it. A tiny
 * file can unpack to gigabytes or describe billions of cells.
 *
 * The sizes written in the archive are not trusted: every file is unpacked
 * here with a hard limit.
 *
 * @returns false when the file is over a limit or is not a readable archive.
 */
export function isXlsxWithinLimits(
  file: Buffer,
  limits: typeof XLSX_LIMITS = XLSX_LIMITS,
): boolean {
  try {
    return checkArchive(file, limits);
  } catch {
    // Unpacking past the limit throws, and so does a damaged archive.
    return false;
  }
}

function checkArchive(file: Buffer, limits: typeof XLSX_LIMITS): boolean {
  const end = findEndOfDirectory(file);
  const entryCount = file.readUInt16LE(end + 10);
  if (entryCount > limits.entries) {
    return false;
  }

  const totals = { unpacked: 0, cells: 0, merged: 0, validated: 0, named: 0 };
  let position = file.readUInt32LE(end + 16);

  for (let index = 0; index < entryCount; index++) {
    if (file.readUInt32LE(position) !== DIRECTORY_ENTRY) {
      return false;
    }

    const content = unpackEntry(
      file,
      position,
      limits.unpackedBytes - totals.unpacked,
    );
    totals.unpacked += content.length;
    if (totals.unpacked > limits.unpackedBytes) {
      return false;
    }

    // The parser finds files by any path, so every XML file is counted.
    const xml = content.toString("latin1");
    totals.cells += countMatches(xml, /<(?:\w+:)?c[\s/>]/g);
    totals.merged += sumRanges(
      xml,
      /<(?:\w+:)?mergeCell\s[^>]*?ref="([^"]*)"/g,
    );
    totals.validated += sumRanges(
      xml,
      /<(?:\w+:)?dataValidation\s[^>]*?sqref="([^"]*)"/g,
    );
    totals.named += sumRanges(
      xml,
      /<(?:\w+:)?definedName(?:\s[^>]*)?>([^<]*)</g,
    );
    if (
      totals.cells > limits.cells ||
      totals.merged > limits.mergedCells ||
      totals.validated > limits.validatedCells ||
      totals.named > limits.namedCells
    ) {
      return false;
    }

    position +=
      46 +
      file.readUInt16LE(position + 28) +
      file.readUInt16LE(position + 30) +
      file.readUInt16LE(position + 32);
  }

  return true;
}

function findEndOfDirectory(file: Buffer): number {
  // The record is 22 bytes, plus a comment of at most 65,535 bytes.
  const first = Math.max(0, file.length - 22 - 0xffff);
  for (let position = file.length - 22; position >= first; position--) {
    if (file.readUInt32LE(position) === END_OF_DIRECTORY) {
      return position;
    }
  }
  throw new Error("Not a zip archive");
}

function unpackEntry(file: Buffer, entry: number, maxBytes: number): Buffer {
  const method = file.readUInt16LE(entry + 10);
  const packedSize = file.readUInt32LE(entry + 20);
  const local = file.readUInt32LE(entry + 42);
  if (file.readUInt32LE(local) !== LOCAL_ENTRY) {
    throw new Error("Damaged archive");
  }

  const start =
    local + 30 + file.readUInt16LE(local + 26) + file.readUInt16LE(local + 28);
  if (start + packedSize > file.length) {
    throw new Error("Damaged archive");
  }
  const packed = file.subarray(start, start + packedSize);

  if (method === 0) return packed;
  if (method !== 8) throw new Error("Unsupported compression");
  if (packedSize === 0) return packed;
  return inflateRawSync(packed, { maxOutputLength: Math.max(1, maxBytes) });
}

function countMatches(text: string, pattern: RegExp): number {
  let count = 0;
  for (const _match of text.matchAll(pattern)) count++;
  return count;
}

/** Adds up the cells of every range in the first group of each match. */
function sumRanges(text: string, pattern: RegExp): number {
  let total = 0;
  for (const [, ranges = ""] of text.matchAll(pattern)) {
    for (const range of ranges.split(/[\s,]+/)) total += countCells(range);
  }
  return total;
}

/** Cells in a range such as `A1:C3`, `Sheet1!$A$1:$C$3`, `A:C` or `1:3`. */
function countCells(range: string): number {
  const reference = range.slice(range.lastIndexOf("!") + 1).replaceAll("$", "");
  const [from = "", to = from] = reference.split(":");
  const first = from.match(/^([A-Za-z]{0,3})(\d{0,7})$/);
  const last = to.match(/^([A-Za-z]{0,3})(\d{0,7})$/);
  if (!first || !last) {
    return 0;
  }

  const columns =
    Math.abs(toColumn(last[1], MAX_COLUMNS) - toColumn(first[1], 1)) + 1;
  const rows =
    Math.abs(Number(last[2] || MAX_ROWS) - Number(first[2] || 1)) + 1;
  return columns * rows;
}

function toColumn(letters: string | undefined, fallback: number): number {
  if (!letters) return fallback;
  let column = 0;
  for (const letter of letters.toUpperCase()) {
    column = column * 26 + letter.charCodeAt(0) - 64;
  }
  return column;
}
