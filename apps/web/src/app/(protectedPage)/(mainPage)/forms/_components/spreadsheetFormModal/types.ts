export type SpreadsheetWizardStep =
  | "source"
  | "select"
  | "review"
  | "creating"
  | "error";

export type SpreadsheetSourceChoice =
  | {
      type: "google_sheet";
      spreadsheetId: string;
      spreadsheetName: string;
    }
  | {
      type: "excel_upload";
      fileName: string;
      fileBase64: string;
    };

export type SuggestedInputType = "text" | "multipleChoice" | "datePicker";

export interface PreviewTab {
  title: string;
  index: number;
  sheetId?: number;
}

export interface PreviewColumn {
  columnIndex: number;
  columnLetter: string;
  headerText: string;
  sampleValues: string[];
  sampleValue: string | null;
  isFormula: boolean;
  suggestedInputType: SuggestedInputType;
  suggestedOptions: string[];
  suggestedSelected: boolean;
}

export interface SpreadsheetPreview {
  tabs: PreviewTab[];
  selectedTab: string;
  detectedHeaderRow: number;
  headerRowCandidates: number[];
  columns: PreviewColumn[];
  warnings: string[];
}

export interface EditableColumn extends PreviewColumn {
  selected: boolean;
  fieldName: string;
  fieldDescription: string;
  inputType: SuggestedInputType;
  optionsText: string;
}

export interface SpreadsheetWizardState {
  step: SpreadsheetWizardStep;
  source: SpreadsheetSourceChoice | null;
  preview: SpreadsheetPreview | null;
  tabTitle: string;
  headerRow: number;
  /** Header row that produced the currently displayed columns. */
  columnsHeaderRow: number;
  columns: EditableColumn[];
  formName: string;
  error?: string;
}
