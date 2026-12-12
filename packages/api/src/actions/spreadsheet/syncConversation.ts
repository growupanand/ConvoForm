import { and, eq } from "@convoform/db";
import {
  type Conversation,
  form,
  formSpreadsheet,
  formSpreadsheetSync,
  formVersion,
} from "@convoform/db/src/schema";

import {
  findUserGoogleConnection,
  getGoogleConnectionById,
  withGoogleSheetsClient,
} from "../../lib/google";
import { appendGoogleSheetRow } from "../../lib/spreadsheet/google";
import { resolveTrackingColumns } from "../../lib/spreadsheet/tracking";
import { formatFieldValueForExport } from "../../lib/videoAnswer";
import type { ActionContext } from "../../types/actionContextType";

const MAX_STORED_ERROR_LENGTH = 2000;

export type SpreadsheetSyncResult =
  | { status: "skipped" }
  | { status: "already_synced" }
  | { status: "success" }
  | { status: "failed"; error: string };

/**
 * Writes one finished, non-preview conversation to the form's spreadsheet
 * source. Excel sources are read-only copies and are skipped here; their
 * download is rebuilt from the stored upload and conversation rows.
 */
export async function syncConversationToSpreadsheet(
  conversation: Conversation,
  ctx: ActionContext,
): Promise<SpreadsheetSyncResult> {
  if (!conversation.finishedAt) return { status: "skipped" };
  if (conversation.metaData?.isOwnerPreview) return { status: "skipped" };

  const source = await ctx.db.query.formSpreadsheet.findFirst({
    where: eq(formSpreadsheet.formId, conversation.formId),
  });

  if (!source || source.sourceType !== "google_sheet") {
    return { status: "skipped" };
  }

  const existingSync = await ctx.db.query.formSpreadsheetSync.findFirst({
    where: and(
      eq(formSpreadsheetSync.formSpreadsheetId, source.id),
      eq(formSpreadsheetSync.conversationId, conversation.id),
    ),
  });

  // A pending row already has a write in flight and a successful row must
  // never be written again. Only a failed row can be retried.
  if (existingSync && existingSync.status !== "failed") {
    return { status: "already_synced" };
  }

  let syncId = existingSync?.id;
  if (existingSync) {
    // Claim the failed row with one conditional update. Two retries can both
    // read "failed"; only the request that actually flips it to "pending" may
    // append, so a retry cannot add the same conversation twice.
    const [claimed] = await ctx.db
      .update(formSpreadsheetSync)
      .set({
        status: "pending",
        error: null,
        syncedAt: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(formSpreadsheetSync.id, existingSync.id),
          eq(formSpreadsheetSync.status, "failed"),
        ),
      )
      .returning();

    if (!claimed) return { status: "already_synced" };
    syncId = claimed.id;
  } else {
    const [inserted] = await ctx.db
      .insert(formSpreadsheetSync)
      .values({
        formSpreadsheetId: source.id,
        conversationId: conversation.id,
        status: "pending",
      })
      .onConflictDoNothing()
      .returning();

    // Another request already claimed this conversation.
    if (!inserted) return { status: "already_synced" };
    syncId = inserted.id;
  }

  if (!syncId) {
    return { status: "failed", error: "Could not start the sheet write." };
  }

  try {
    if (!source.spreadsheetId) {
      throw new Error(
        "This form is missing its Google Sheet. Set it up again from the spreadsheet.",
      );
    }

    let connection = source.integrationId
      ? await getGoogleConnectionById(ctx, source.integrationId)
      : undefined;

    // The form owner is also needed for the tracking/hidden-field columns.
    const formOwner = await ctx.db.query.form.findFirst({
      where: eq(form.id, conversation.formId),
      columns: { userId: true, hiddenFields: true },
    });

    // Tracking columns follow the version the respondent was served, not the
    // current draft.
    let hiddenFields = formOwner?.hiddenFields;
    if (conversation.formVersionId) {
      const version = await ctx.db.query.formVersion.findFirst({
        where: eq(formVersion.id, conversation.formVersionId),
        columns: { snapshot: true },
      });
      hiddenFields = version?.snapshot.form.hiddenFields ?? hiddenFields;
    }

    // The connected account may have been disconnected and reconnected. Fall
    // back to the form creator's current connection so retry works without
    // rebuilding the form.
    if (!connection) {
      if (formOwner?.userId) {
        connection = await findUserGoogleConnection(ctx, formOwner.userId);
      }
    }

    if (!connection) {
      throw new Error(
        "The Google account used to create this form is no longer connected. Reconnect Google Sheets in Settings → Integrations, then retry.",
      );
    }

    if (connection.id !== source.integrationId) {
      await ctx.db
        .update(formSpreadsheet)
        .set({ integrationId: connection.id, updatedAt: new Date() })
        .where(eq(formSpreadsheet.id, source.id));
    }

    const answerByFieldId = Object.fromEntries(
      conversation.formFieldResponses.map((field) => [
        field.id,
        formatFieldValueForExport(
          field.fieldValue,
          field.fieldConfiguration?.inputType,
        ),
      ]),
    );

    const trackingParams = conversation.metaData?.trackingParams ?? {};
    const trackingColumns = resolveTrackingColumns({
      mapping: source.columnMapping,
      hiddenFields,
    }).flatMap((column) => {
      const value = trackingParams[column.hiddenFieldName];
      return value ? [{ ...column, value }] : [];
    });

    const spreadsheetId = source.spreadsheetId;

    await withGoogleSheetsClient(ctx, connection, async (client) => {
      await appendGoogleSheetRow({
        client,
        spreadsheetId,
        tabTitle: source.tabTitle,
        headerRow: source.headerRow,
        mapping: source.columnMapping,
        answerByFieldId,
        trackingColumns,
      });
    });

    await ctx.db
      .update(formSpreadsheetSync)
      .set({
        status: "success",
        error: null,
        syncedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(formSpreadsheetSync.id, syncId));

    await ctx.db
      .update(formSpreadsheet)
      .set({
        lastSyncError: null,
        lastSyncErrorAt: null,
        updatedAt: new Date(),
      })
      .where(eq(formSpreadsheet.id, source.id));

    return { status: "success" };
  } catch (error) {
    const message = (
      error instanceof Error ? error.message : "Could not write to the sheet."
    ).slice(0, MAX_STORED_ERROR_LENGTH);
    const now = new Date();

    await ctx.db
      .update(formSpreadsheetSync)
      .set({
        status: "failed",
        error: message,
        syncedAt: null,
        updatedAt: now,
      })
      .where(eq(formSpreadsheetSync.id, syncId));

    await ctx.db
      .update(formSpreadsheet)
      .set({
        lastSyncError: message,
        lastSyncErrorAt: now,
        updatedAt: now,
      })
      .where(eq(formSpreadsheet.id, source.id));

    return { status: "failed", error: message };
  }
}
