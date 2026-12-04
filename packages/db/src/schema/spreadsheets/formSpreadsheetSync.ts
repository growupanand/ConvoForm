import {
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { getBaseSchema } from "../base";
import { conversation } from "../conversations/conversation";
import type { SpreadsheetSyncStatus } from "./constants";
import { formSpreadsheet } from "./formSpreadsheet";

/**
 * One row per conversation that was handed to a form's spreadsheet source.
 *
 * The unique index keeps write-back idempotent: a conversation is appended at
 * most once. Failures are kept so the owner can retry from the form settings
 * without risking a duplicate row for conversations that already succeeded.
 */
export const formSpreadsheetSync = pgTable(
  "FormSpreadsheetSync",
  {
    ...getBaseSchema(),
    formSpreadsheetId: text("formSpreadsheetId")
      .notNull()
      .references(() => formSpreadsheet.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    conversationId: text("conversationId")
      .notNull()
      .references(() => conversation.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    status: text("status").$type<SpreadsheetSyncStatus>().notNull(),
    error: text("error"),
    syncedAt: timestamp("syncedAt"),
  },
  (table) => [
    uniqueIndex("uq_form_spreadsheet_sync_source_conversation").on(
      table.formSpreadsheetId,
      table.conversationId,
    ),
    index("idx_form_spreadsheet_sync_source_status").on(
      table.formSpreadsheetId,
      table.status,
    ),
  ],
);
