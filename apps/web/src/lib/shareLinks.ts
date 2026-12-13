import {
  MAX_TRACKING_PARAM_VALUE_LENGTH,
  normalizeHiddenFieldName,
} from "@convoform/db/src/schema";

import type { CsvColumn } from "./csv";
import { appendQueryParams } from "./url";

export const MAX_SHARE_LINK_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_SHARE_LINK_ROWS = 5000;
export const MAX_SHARE_LINK_COLUMNS = 100;
export const FORM_LINK_COLUMN_KEY = "form_link";

export const SHARE_LINK_ROW_LIMIT_MESSAGE = `This file has more than ${MAX_SHARE_LINK_ROWS} rows. Split it into smaller files.`;
export const SHARE_LINK_COLUMN_LIMIT_MESSAGE = `This file has more than ${MAX_SHARE_LINK_COLUMNS} columns. Keep only the columns you need.`;

export class ShareLinkFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ShareLinkFileError";
  }
}

export type ShareLinkTable = {
  headers: string[];
  rows: string[][];
};

export type ShareLinkMapping = {
  columnIndex: number;
  /** Unique label used in the downloaded CSV. */
  label: string;
  hiddenField: string | null;
};

export type ShareLinkPlanRow = {
  /** 1-based row number in the uploaded file, counting the header row. */
  rowNumber: number;
  /** Original source cells, truncated to the header width. */
  cells: string[];
  link: string;
};

export type ShareLinkPlan = {
  columns: Array<{
    key: string;
    label: string;
    /** `null` for the generated form link column. */
    sourceIndex: number | null;
  }>;
  mappings: ShareLinkMapping[];
  rows: ShareLinkPlanRow[];
  summary: {
    rowCount: number;
    mappedColumnCount: number;
    unmatchedColumns: string[];
    missingHiddenFields: string[];
    rowsWithoutValues: number;
    longValueCount: number;
  };
};

/**
 * Builds the preview/download model. Columns are matched to declared hidden
 * fields by normalized header text, e.g. `Advisor Code` becomes
 * `advisor_code`. Every source column is preserved in the output; only the
 * matched ones are put into the URL.
 */
export function planShareLinks(input: {
  table: ShareLinkTable;
  hiddenFields: readonly string[];
  formUrl: string;
}): ShareLinkPlan {
  const { table, formUrl } = input;
  const declaredFields = input.hiddenFields
    .map((field) => field.trim())
    .filter(Boolean);
  const hiddenFieldByNormalizedName = new Map(
    declaredFields.map((field) => [normalizeHiddenFieldName(field), field]),
  );

  const usedLabels = new Set<string>();
  const usedHiddenFields = new Set<string>();
  const mappings: ShareLinkMapping[] = [];
  const columns: ShareLinkPlan["columns"] = [];

  const uniqueLabel = (base: string) => {
    let label = base;
    let suffix = 2;

    while (usedLabels.has(label.toLowerCase())) {
      label = `${base} (${suffix})`;
      suffix++;
    }

    usedLabels.add(label.toLowerCase());
    return label;
  };

  table.headers.forEach((rawHeader, columnIndex) => {
    const header = rawHeader.trim();
    const label = header || `Column ${columnIndex + 1}`;
    usedLabels.add(label.toLowerCase());
    const normalizedHeader = normalizeHiddenFieldName(header);
    const matchedHiddenField =
      hiddenFieldByNormalizedName.get(normalizedHeader) ?? null;
    const hiddenField =
      matchedHiddenField && !usedHiddenFields.has(matchedHiddenField)
        ? matchedHiddenField
        : null;

    if (hiddenField) {
      usedHiddenFields.add(hiddenField);
    }

    mappings.push({ columnIndex, label, hiddenField });
    columns.push({
      key: `column_${columnIndex}`,
      label,
      sourceIndex: columnIndex,
    });
  });

  const formLinkLabel = uniqueLabel(FORM_LINK_COLUMN_KEY);
  columns.push({
    key: FORM_LINK_COLUMN_KEY,
    label: formLinkLabel,
    sourceIndex: null,
  });

  const mappedColumnCount = mappings.filter(
    (mapping) => mapping.hiddenField !== null,
  ).length;
  const unmatchedColumns = mappings
    .filter((mapping) => mapping.hiddenField === null)
    .map((mapping) => mapping.label);
  const missingHiddenFields = declaredFields.filter(
    (field) => !usedHiddenFields.has(field),
  );

  const rows: ShareLinkPlanRow[] = [];
  let rowsWithoutValues = 0;
  let longValueCount = 0;

  table.rows.forEach((sourceRow, rowIndex) => {
    if (sourceRow.every((cell) => cell.trim() === "")) {
      return;
    }

    const cells = table.headers.map(
      (_header, columnIndex) => sourceRow[columnIndex] ?? "",
    );
    const hiddenValues = new Map<string, string>();

    for (const mapping of mappings) {
      if (!mapping.hiddenField) continue;

      const value = (cells[mapping.columnIndex] ?? "").trim();
      if (!value) continue;

      if (value.length > MAX_TRACKING_PARAM_VALUE_LENGTH) {
        longValueCount++;
      }

      hiddenValues.set(mapping.hiddenField, value);
    }

    if (hiddenValues.size === 0) {
      rowsWithoutValues++;
    }

    const params = new URLSearchParams();
    for (const hiddenField of declaredFields) {
      const value = hiddenValues.get(hiddenField);
      if (value) {
        params.set(hiddenField, value);
      }
    }

    const link =
      hiddenValues.size === 0 ? "" : appendQueryParams(formUrl, params);

    rows.push({
      rowNumber: rowIndex + 2,
      cells,
      link,
    });
  });

  return {
    columns,
    mappings,
    rows,
    summary: {
      rowCount: rows.length,
      mappedColumnCount,
      unmatchedColumns,
      missingHiddenFields,
      rowsWithoutValues,
      longValueCount,
    },
  };
}

/** Output headers and rows ready for `downloadCsv`. */
export function buildShareLinkCsv(plan: ShareLinkPlan): {
  headers: CsvColumn[];
  rows: Array<Record<string, string>>;
} {
  return {
    headers: plan.columns.map(({ key, label }) => ({ key, label })),
    rows: plan.rows.map((row) => {
      const record: Record<string, string> = {};

      for (const column of plan.columns) {
        record[column.key] =
          column.sourceIndex === null
            ? row.link
            : row.cells[column.sourceIndex] ?? "";
      }

      return record;
    }),
  };
}

export function buildShareLinkTemplate(
  hiddenFields: readonly string[],
): CsvColumn[] {
  return hiddenFields.map((hiddenField) => ({
    key: hiddenField,
    label: hiddenField,
  }));
}

export function shareLinksFileName(formName: string, suffix: string): string {
  const slug = formName
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");

  return `${slug || "form"}-${suffix}.csv`;
}
