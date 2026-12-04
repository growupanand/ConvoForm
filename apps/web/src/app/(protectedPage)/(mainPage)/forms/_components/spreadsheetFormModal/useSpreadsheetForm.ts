"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { api } from "@/trpc/react";
import type {
  EditableColumn,
  PreviewColumn,
  SpreadsheetPreview,
  SpreadsheetSourceChoice,
  SpreadsheetWizardState,
  SuggestedInputType,
} from "./types";

const MAX_EXCEL_FILE_SIZE = 5 * 1024 * 1024;

const initialState: SpreadsheetWizardState = {
  step: "source",
  source: null,
  preview: null,
  tabTitle: "",
  headerRow: 1,
  columnsHeaderRow: 1,
  columns: [],
  formName: "",
};

export interface SpreadsheetFormModalProps {
  open: boolean;
  setOpen: (open: boolean) => void;
  onCreated?: (formId: string) => void;
}

export function useSpreadsheetForm({
  open,
  setOpen,
  onCreated,
}: SpreadsheetFormModalProps) {
  const router = useRouter();
  const [state, setState] = useState<SpreadsheetWizardState>(initialState);

  const googlePreviewMutation =
    api.spreadsheet.previewGoogleSheet.useMutation();
  const excelPreviewMutation = api.spreadsheet.previewExcel.useMutation();
  const createGoogleMutation =
    api.spreadsheet.createFromGoogleSheet.useMutation();
  const createExcelMutation = api.spreadsheet.createFromExcel.useMutation();

  const { data: integrations, isLoading: isLoadingIntegrations } =
    api.integration.list.useQuery(undefined, {
      enabled: open,
      refetchOnMount: true,
      refetchOnWindowFocus: true,
    });

  const isGoogleConnected =
    integrations?.find((integration) => integration.id === "google_sheets")
      ?.connected ?? false;

  const isLoadingPreview =
    googlePreviewMutation.isPending || excelPreviewMutation.isPending;
  const isCreating =
    createGoogleMutation.isPending || createExcelMutation.isPending;

  useEffect(() => {
    if (!open) {
      setState(initialState);
    }
  }, [open]);

  const applyPreview = useCallback(
    (preview: SpreadsheetPreview, formName: string) => {
      setState((current) => ({
        ...current,
        step: "select",
        preview,
        tabTitle: preview.selectedTab,
        headerRow: preview.detectedHeaderRow,
        columnsHeaderRow: preview.detectedHeaderRow,
        formName: current.formName || formName,
        columns: preview.columns.map(toEditableColumn),
        error: undefined,
      }));
    },
    [],
  );

  const handleGoogleSelect = useCallback(
    async (spreadsheetId: string, spreadsheetName: string) => {
      if (!isGoogleConnected) return;

      const source: SpreadsheetSourceChoice = {
        type: "google_sheet",
        spreadsheetId,
        spreadsheetName,
      };

      setState((current) => ({
        ...current,
        step: "source",
        source,
        preview: null,
        columns: [],
        formName: spreadsheetName.slice(0, 200),
        error: undefined,
      }));

      try {
        const preview = await googlePreviewMutation.mutateAsync({
          spreadsheetId,
        });
        applyPreview(preview, spreadsheetName);
      } catch (error) {
        setState((current) => ({
          ...current,
          step: "source",
          error: errorMessage(error),
        }));
      }
    },
    [applyPreview, googlePreviewMutation, isGoogleConnected],
  );

  const handleExcelFile = useCallback(
    async (file: File) => {
      setState((current) => ({ ...current, error: undefined }));

      if (!file.name.toLowerCase().endsWith(".xlsx")) {
        setState((current) => ({
          ...current,
          error:
            "Upload an Excel workbook in .xlsx format. .xls, .xlsm, .csv and other formats are not supported yet.",
        }));
        return;
      }

      if (file.size > MAX_EXCEL_FILE_SIZE) {
        setState((current) => ({
          ...current,
          error: "The file is larger than 5 MB. Upload a smaller .xlsx file.",
        }));
        return;
      }

      let fileBase64: string;
      try {
        fileBase64 = await readFileAsDataUrl(file);
      } catch {
        setState((current) => ({
          ...current,
          error: "We could not read this file. Try choosing it again.",
        }));
        return;
      }

      const source: SpreadsheetSourceChoice = {
        type: "excel_upload",
        fileName: file.name,
        fileBase64,
      };

      setState((current) => ({
        ...current,
        step: "source",
        source,
        preview: null,
        columns: [],
        formName: stripExcelExtension(file.name),
        error: undefined,
      }));

      try {
        const preview = await excelPreviewMutation.mutateAsync({
          fileName: file.name,
          fileBase64,
        });
        applyPreview(preview, stripExcelExtension(file.name));
      } catch (error) {
        setState((current) => ({
          ...current,
          step: "source",
          error: errorMessage(error),
        }));
      }
    },
    [applyPreview, excelPreviewMutation],
  );

  const runPreview = useCallback(
    async (input: { tabName?: string; headerRow?: number }) => {
      const source = state.source;
      if (!source) return;

      setState((current) => ({ ...current, error: undefined }));

      try {
        const preview =
          source.type === "google_sheet"
            ? await googlePreviewMutation.mutateAsync({
                spreadsheetId: source.spreadsheetId,
                ...input,
              })
            : await excelPreviewMutation.mutateAsync({
                fileName: source.fileName,
                fileBase64: source.fileBase64,
                ...input,
              });

        setState((current) => ({
          ...current,
          preview,
          tabTitle: preview.selectedTab,
          headerRow: input.headerRow ?? preview.detectedHeaderRow,
          columnsHeaderRow: input.headerRow ?? preview.detectedHeaderRow,
          columns: preview.columns.map(toEditableColumn),
          error: undefined,
        }));
      } catch (error) {
        setState((current) => ({
          ...current,
          error: errorMessage(error),
        }));
      }
    },
    [excelPreviewMutation, googlePreviewMutation, state.source],
  );

  const handleTabChange = useCallback(
    (tabTitle: string) => {
      setState((current) => ({ ...current, tabTitle }));
      void runPreview({ tabName: tabTitle });
    },
    [runPreview],
  );

  const handleHeaderRowChange = useCallback((headerRow: number) => {
    setState((current) => ({
      ...current,
      headerRow:
        Number.isFinite(headerRow) && headerRow > 0
          ? Math.min(headerRow, 100)
          : 1,
    }));
  }, []);

  const reloadColumns = useCallback(() => {
    void runPreview({
      tabName: state.tabTitle,
      headerRow: state.headerRow,
    });
  }, [runPreview, state.headerRow, state.tabTitle]);

  const toggleColumn = useCallback((columnIndex: number) => {
    setState((current) => ({
      ...current,
      columns: current.columns.map((column) =>
        column.columnIndex === columnIndex
          ? { ...column, selected: !column.selected }
          : column,
      ),
    }));
  }, []);

  const updateColumn = useCallback(
    (columnIndex: number, patch: Partial<EditableColumn>) => {
      setState((current) => ({
        ...current,
        columns: current.columns.map((column) =>
          column.columnIndex === columnIndex ? { ...column, ...patch } : column,
        ),
      }));
    },
    [],
  );

  const selectAllColumns = useCallback((selected: boolean) => {
    setState((current) => ({
      ...current,
      columns: current.columns.map((column) => ({ ...column, selected })),
    }));
  }, []);

  const setFormName = useCallback((formName: string) => {
    setState((current) => ({ ...current, formName }));
  }, []);

  const goToReview = useCallback(() => {
    setState((current) => {
      if (!current.columns.some((column) => column.selected)) {
        return { ...current, error: "Select at least one column." };
      }
      return { ...current, step: "review", error: undefined };
    });
  }, []);

  const backToSelect = useCallback(() => {
    setState((current) => ({
      ...current,
      step: "select",
      error: undefined,
    }));
  }, []);

  const backToSource = useCallback(() => {
    setState((current) => ({
      ...current,
      step: "source",
      source: null,
      preview: null,
      columns: [],
      tabTitle: "",
      headerRow: 1,
      columnsHeaderRow: 1,
      formName: "",
      error: undefined,
    }));
  }, []);

  const createForm = useCallback(async () => {
    const source = state.source;
    if (!source) return;

    if (!state.formName.trim()) {
      setState((current) => ({
        ...current,
        error: "Give the form a name.",
      }));
      return;
    }

    const selected = state.columns.filter((column) => column.selected);
    if (selected.length === 0) {
      setState((current) => ({
        ...current,
        step: "select",
        error: "Select at least one column.",
      }));
      return;
    }

    const columns = state.columns.map((column) => ({
      columnIndex: column.columnIndex,
      columnLetter: column.columnLetter,
      headerText: column.headerText,
      selected: column.selected,
      fieldName: column.selected ? column.fieldName.trim() : undefined,
      fieldDescription: column.selected
        ? column.fieldDescription.trim()
        : undefined,
      inputType: column.selected ? column.inputType : undefined,
      options:
        column.selected && column.inputType === "multipleChoice"
          ? splitOptions(column.optionsText)
          : undefined,
    }));

    setState((current) => ({ ...current, step: "creating", error: undefined }));

    try {
      const result =
        source.type === "google_sheet"
          ? await createGoogleMutation.mutateAsync({
              formName: state.formName.trim(),
              spreadsheetId: source.spreadsheetId,
              spreadsheetName: source.spreadsheetName,
              tabTitle: state.tabTitle,
              headerRow: state.headerRow,
              columns,
            })
          : await createExcelMutation.mutateAsync({
              formName: state.formName.trim(),
              fileName: source.fileName,
              fileBase64: source.fileBase64,
              tabTitle: state.tabTitle,
              headerRow: state.headerRow,
              columns,
            });

      setOpen(false);
      if (onCreated) {
        onCreated(result.id);
      } else {
        router.push(`/forms/${result.id}`);
      }
    } catch (error) {
      setState((current) => ({
        ...current,
        step: "review",
        error: errorMessage(error),
      }));
    }
  }, [
    createExcelMutation,
    createGoogleMutation,
    onCreated,
    router,
    setOpen,
    state.columns,
    state.formName,
    state.headerRow,
    state.source,
    state.tabTitle,
  ]);

  return {
    state,
    isGoogleConnected,
    isLoadingIntegrations,
    isLoadingPreview,
    isCreating,
    handleGoogleSelect,
    handleExcelFile,
    handleTabChange,
    handleHeaderRowChange,
    reloadColumns,
    toggleColumn,
    updateColumn,
    selectAllColumns,
    setFormName,
    goToReview,
    backToSelect,
    backToSource,
    createForm,
    handleClose: () => setOpen(false),
  };
}

function toEditableColumn(column: PreviewColumn): EditableColumn {
  return {
    ...column,
    selected: column.suggestedSelected,
    fieldName: column.headerText.slice(0, 200),
    fieldDescription: suggestFieldDescription(
      column.headerText,
      column.sampleValue,
    ).slice(0, 1000),
    inputType: column.suggestedInputType,
    optionsText: column.suggestedOptions
      .map((option) => option.slice(0, 200))
      .join(", "),
  };
}

function suggestFieldDescription(
  header: string,
  sampleValue: string | null,
): string {
  const trimmed = header.trim();
  if (trimmed.endsWith("?")) return trimmed;
  const lower = trimmed.toLowerCase();
  if (sampleValue) {
    return `Ask the respondent for their ${lower}. For example: ${sampleValue}`;
  }
  return `Ask the respondent for their ${lower}.`;
}

function splitOptions(value: string): string[] {
  return value
    .split(",")
    .map((option) => option.trim())
    .filter(Boolean);
}

function stripExcelExtension(fileName: string): string {
  return fileName.replace(/\.xlsx$/i, "").trim() || "Spreadsheet form";
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () =>
      reject(reader.error ?? new Error("Could not read the file"));
    reader.readAsDataURL(file);
  });
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "Something went wrong. Try again.";
}

export function inputTypeLabel(inputType: SuggestedInputType): string {
  switch (inputType) {
    case "datePicker":
      return "Date";
    case "multipleChoice":
      return "Multiple choice";
    default:
      return "Text";
  }
}
