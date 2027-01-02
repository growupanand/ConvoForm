import type { InputTypeSchema } from "@convoform/db/src/schema/formFields/validation";
import { PublicError } from "../publicError";

export type SuggestedInputType = Extract<
  InputTypeSchema,
  "text" | "multipleChoice" | "datePicker"
>;

export interface SpreadsheetTab {
  title: string;
  index: number;
  sheetId?: number;
}

export interface SpreadsheetColumn {
  /** Zero-based column index in the sheet. */
  columnIndex: number;
  /** Spreadsheet column letter (A, B, ...). */
  columnLetter: string;
  headerText: string;
  /** Up to five sample values from the rows below the header. */
  sampleValues: string[];
  /** First non-empty sample, used for the column list and question wording. */
  sampleValue: string | null;
  isFormula: boolean;
  suggestedInputType: SuggestedInputType;
  suggestedOptions: string[];
  suggestedSelected: boolean;
}

export class SpreadsheetValidationError extends PublicError {
  readonly code:
    | "invalid_file"
    | "no_header_row"
    | "empty_header_row"
    | "duplicate_headers"
    | "merged_header"
    | "invalid_mapping";

  constructor(code: SpreadsheetValidationError["code"], message: string) {
    super(message);
    this.name = "SpreadsheetValidationError";
    this.code = code;
  }
}
