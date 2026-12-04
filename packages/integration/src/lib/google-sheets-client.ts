import type { OAuth2Client } from "google-auth-library";
import { google as googleApis, type sheets_v4 } from "googleapis";

export interface GoogleSheetTab {
  sheetId: number;
  title: string;
  index: number;
  rowCount?: number;
  columnCount?: number;
  /** Merged ranges on this tab, zero-based and end-exclusive. */
  merges: GoogleSheetMerge[];
}

export interface GoogleSheetMerge {
  /** Zero-based row index, inclusive. */
  startRowIndex: number;
  /** Zero-based row index, exclusive. */
  endRowIndex: number;
  startColumnIndex: number;
  endColumnIndex: number;
}

export interface GoogleSheetMetadata {
  tabs: GoogleSheetTab[];
}

const DEFAULT_LAST_COLUMN = "ZZ";

/** Converts a zero-based column index to a spreadsheet column letter. */
export function columnIndexToLetter(index: number): string {
  if (!Number.isInteger(index) || index < 0) {
    throw new Error(`Invalid column index: ${index}`);
  }

  let remaining = index;
  let letters = "";
  while (remaining >= 0) {
    letters = String.fromCharCode(65 + (remaining % 26)) + letters;
    remaining = Math.floor(remaining / 26) - 1;
  }
  return letters;
}

/** Converts a spreadsheet column letter to a zero-based index. */
export function columnLetterToIndex(letter: string): number {
  const normalized = letter.trim().toUpperCase();
  if (!/^[A-Z]+$/.test(normalized)) {
    throw new Error(`Invalid column letter: ${letter}`);
  }

  let index = 0;
  for (const character of normalized) {
    index = index * 26 + (character.charCodeAt(0) - 64);
  }
  return index - 1;
}

/** Quotes a tab title for use inside an A1 range. */
export function quoteSheetTitle(title: string): string {
  return `'${title.replaceAll("'", "''")}'`;
}

export function createGoogleOAuthClient(input: {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  accessToken: string;
  refreshToken?: string;
}): OAuth2Client {
  const client = new googleApis.auth.OAuth2(
    input.clientId,
    input.clientSecret,
    input.redirectUri,
  );
  client.setCredentials({
    access_token: input.accessToken,
    refresh_token: input.refreshToken,
  });
  return client;
}

/**
 * Small wrapper around the Google Sheets values and metadata APIs.
 *
 * This is deliberately separate from `GoogleSheetsProvider`: the provider
 * keeps the existing auto-create/header behaviour for old integrations, while
 * spreadsheet sources must only read known tabs and append mapped columns.
 */
export class GoogleSheetsClient {
  private readonly sheets: sheets_v4.Sheets;

  constructor(auth: OAuth2Client) {
    this.sheets = googleApis.sheets({ version: "v4", auth });
  }

  async getMetadata(spreadsheetId: string): Promise<GoogleSheetMetadata> {
    const response = await this.sheets.spreadsheets.get(
      {
        spreadsheetId,
        fields: "sheets(properties(sheetId,index,title,gridProperties),merges)",
      },
      { timeout: 15_000 },
    );

    const tabs: GoogleSheetTab[] = [];

    for (const sheet of response.data.sheets ?? []) {
      const properties = sheet.properties;
      if (!properties?.title) continue;

      const merges: GoogleSheetMerge[] = [];
      for (const merge of sheet.merges ?? []) {
        merges.push({
          startRowIndex: merge.startRowIndex ?? 0,
          endRowIndex: merge.endRowIndex ?? 0,
          startColumnIndex: merge.startColumnIndex ?? 0,
          endColumnIndex: merge.endColumnIndex ?? 0,
        });
      }

      tabs.push({
        sheetId: properties.sheetId ?? 0,
        title: properties.title,
        index: properties.index ?? tabs.length,
        rowCount: properties.gridProperties?.rowCount ?? undefined,
        columnCount: properties.gridProperties?.columnCount ?? undefined,
        merges,
      });
    }

    return {
      tabs: tabs.sort((a, b) => a.index - b.index),
    };
  }

  async readRows(input: {
    spreadsheetId: string;
    tabTitle: string;
    startRow: number;
    endRow: number;
    lastColumn?: string;
    valueRenderOption?: "FORMATTED_VALUE" | "FORMULA";
  }): Promise<string[][]> {
    const lastColumn = input.lastColumn ?? DEFAULT_LAST_COLUMN;
    const range = `${quoteSheetTitle(input.tabTitle)}!A${input.startRow}:${lastColumn}${input.endRow}`;

    const response = await this.sheets.spreadsheets.values.get(
      {
        spreadsheetId: input.spreadsheetId,
        range,
        valueRenderOption: input.valueRenderOption ?? "FORMATTED_VALUE",
        ...(input.valueRenderOption === "FORMULA"
          ? {}
          : { dateTimeRenderOption: "FORMATTED_STRING" as const }),
      },
      { timeout: 15_000 },
    );

    return (response.data.values ?? []).map((row) =>
      row.map((cell) =>
        cell === null || cell === undefined ? "" : String(cell),
      ),
    );
  }

  /**
   * Appends one row below the existing data in the tab. The range starts at A1
   * and spans the mapped columns so Google does not shift values into other
   * columns. Headers are never written.
   */
  async appendRow(input: {
    spreadsheetId: string;
    tabTitle: string;
    values: string[];
  }): Promise<void> {
    if (input.values.length === 0) {
      throw new Error("Cannot append an empty row");
    }

    const lastColumn = columnIndexToLetter(input.values.length - 1);
    const range = `${quoteSheetTitle(input.tabTitle)}!A1:${lastColumn}1`;

    await this.sheets.spreadsheets.values.append(
      {
        spreadsheetId: input.spreadsheetId,
        range,
        // RAW keeps respondent answers as text. USER_ENTERED would execute a
        // value that starts with "=" as a formula in the owner's sheet.
        valueInputOption: "RAW",
        insertDataOption: "INSERT_ROWS",
        requestBody: {
          values: [input.values],
        },
      },
      { timeout: 15_000 },
    );
  }
}
