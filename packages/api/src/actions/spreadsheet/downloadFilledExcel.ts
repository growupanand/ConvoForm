import { and, eq } from "@convoform/db";
import { formSpreadsheet } from "@convoform/db/src/schema";
import { fileStorageService } from "@convoform/file-storage";
import { TRPCError } from "@trpc/server";

import { buildExcelRows } from "../../lib/spreadsheet/download";
import { buildFilledExcel } from "../../lib/spreadsheet/excel";
import type { ActionContext } from "../../types/actionContextType";

export interface FilledExcelDownload {
  buffer: Buffer;
  fileName: string;
  conversationCount: number;
}

/**
 * Builds a filled copy of the workbook a form was created from. The stored
 * original is only read, never overwritten.
 */
export async function buildFilledExcelDownload(
  ctx: ActionContext,
  input: { formId: string; organizationId: string },
): Promise<FilledExcelDownload> {
  const source = await ctx.db.query.formSpreadsheet.findFirst({
    where: and(
      eq(formSpreadsheet.formId, input.formId),
      eq(formSpreadsheet.organizationId, input.organizationId),
    ),
  });

  if (!source || source.sourceType !== "excel_upload") {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "This form was not created from an uploaded Excel file.",
    });
  }

  if (!source.excelStoredPath) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "The original Excel file is no longer available.",
    });
  }

  const conversations = await ctx.db.query.conversation.findMany({
    where: (conversation, { and, eq, isNotNull }) =>
      and(
        eq(conversation.formId, input.formId),
        eq(conversation.organizationId, input.organizationId),
        isNotNull(conversation.finishedAt),
      ),
    orderBy: (conversation, { asc }) => [asc(conversation.createdAt)],
  });

  const rows = buildExcelRows(conversations, source.columnMapping);

  try {
    const original = await fileStorageService.getFileBuffer(
      source.excelStoredPath,
    );
    const filled = await buildFilledExcel({
      buffer: original,
      tabName: source.tabTitle,
      headerRow: source.headerRow,
      mapping: source.columnMapping,
      rows,
    });

    return {
      buffer: filled,
      fileName: filledFileName(source.excelFileName ?? "spreadsheet.xlsx"),
      conversationCount: rows.length,
    };
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message:
        error instanceof Error
          ? error.message
          : "Could not build the filled Excel file.",
    });
  }
}

function filledFileName(originalName: string): string {
  const baseName = originalName.replace(/\.xlsx$/i, "") || "spreadsheet";
  return `${baseName}-filled.xlsx`;
}
