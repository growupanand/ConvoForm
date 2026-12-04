import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { getBaseSchema } from "../base";
import { form } from "../forms/form";
import { integration } from "../integrations/integration";
import type {
  SpreadsheetColumnMapping,
  SpreadsheetSourceType,
} from "./constants";

/**
 * The spreadsheet a form was created from. A form has at most one source.
 *
 * For Google Sheets the source keeps the spreadsheet id, name, tab title and
 * optional sheet id. For Excel uploads the original file is stored in object
 * storage and only its metadata is kept here.
 */
export const formSpreadsheet = pgTable(
  "FormSpreadsheet",
  {
    ...getBaseSchema(),
    formId: text("formId")
      .notNull()
      .references(() => form.id, { onDelete: "cascade", onUpdate: "cascade" }),
    organizationId: text("organizationId").notNull(),
    sourceType: text("sourceType").$type<SpreadsheetSourceType>().notNull(),

    // Google Sheet source
    spreadsheetId: text("spreadsheetId"),
    spreadsheetName: text("spreadsheetName"),
    tabTitle: text("tabTitle").notNull(),
    sheetId: integer("sheetId"),
    /**
     * The integration whose OAuth tokens are used for reads and appends. Stored
     * per source so write-back never depends on whichever member is logged in.
     */
    integrationId: text("integrationId").references(() => integration.id, {
      onDelete: "set null",
    }),

    // Excel upload source
    excelFileName: text("excelFileName"),
    excelStoredPath: text("excelStoredPath"),
    excelFileSize: integer("excelFileSize"),

    /** Header row number, one-based, matching how spreadsheets count rows. */
    headerRow: integer("headerRow").notNull(),

    /**
     * Every detected column, including unselected ones. Selected entries carry
     * the form field id so a renamed field stays wired to its column.
     */
    columnMapping: jsonb("columnMapping")
      .$type<SpreadsheetColumnMapping[]>()
      .notNull()
      .default([]),

    lastSyncError: text("lastSyncError"),
    lastSyncErrorAt: timestamp("lastSyncErrorAt"),
  },
  (table) => [
    uniqueIndex("uq_form_spreadsheet_form_id").on(table.formId),
    index("idx_form_spreadsheet_org").on(table.organizationId),
  ],
);
