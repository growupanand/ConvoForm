import { and, eq } from "@convoform/db";
import {
  form,
  formSpreadsheet,
  formSpreadsheetSync,
} from "@convoform/db/src/schema";
import { fileStorageService } from "@convoform/file-storage";
import { columnIndexToLetter } from "@convoform/integration";
import { enforceRateLimit, isRateLimitError } from "@convoform/rate-limiter";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";

import type { CreateFormInput } from "../actions/form/createForm";
import { createForm } from "../actions/form/createForm";
import { isOrganizationMember } from "../actions/organization/isOrganizationMember";
import { syncConversationToSpreadsheet } from "../actions/spreadsheet/syncConversation";
import { assertFormInOrg } from "../lib/formAccess";
import {
  getGoogleConnectionById,
  getUserGoogleConnection,
  withGoogleSheetsClient,
} from "../lib/google";
import { PublicError } from "../lib/publicError";
import { assertSpreadsheetHeaderMatches } from "../lib/spreadsheet/columns";
import { parseExcelForPreview } from "../lib/spreadsheet/excel";
import {
  attachFieldIdsToMapping,
  buildSpreadsheetForm,
  buildSpreadsheetFormDefaults,
} from "../lib/spreadsheet/form";
import { parseGoogleSheetForPreview } from "../lib/spreadsheet/google";
import { SpreadsheetValidationError } from "../lib/spreadsheet/types";
import { orgPermissionProcedure } from "../procedures/orgPermissionProcedure";
import { orgProtectedProcedure } from "../procedures/orgProtectedProcedure";
import { createTRPCRouter } from "../trpc";

const MAX_EXCEL_FILE_SIZE = 5 * 1024 * 1024;

const suggestedInputTypeSchema = z.enum([
  "text",
  "multipleChoice",
  "datePicker",
]);

const spreadsheetColumnInputSchema = z.object({
  columnIndex: z.number().int().min(0).max(10_000),
  columnLetter: z.string().min(1).max(10),
  headerText: z.string().min(1).max(500),
  selected: z.boolean(),
  fieldName: z.string().max(200).optional(),
  fieldDescription: z.string().max(1000).optional(),
  inputType: suggestedInputTypeSchema.optional(),
  options: z.array(z.string().max(200)).max(30).optional(),
});

const previewInputSchema = z.object({
  spreadsheetId: z.string().min(1).max(200),
  tabName: z.string().min(1).max(200).optional(),
  headerRow: z.number().int().min(1).max(100).optional(),
});

const excelPreviewInputSchema = z.object({
  fileName: z.string().min(1).max(255),
  fileBase64: z.string().min(1).max(8_000_000),
  tabName: z.string().min(1).max(200).optional(),
  headerRow: z.number().int().min(1).max(100).optional(),
});

const createFromGoogleSheetInputSchema = z.object({
  formName: z.string().trim().min(1).max(200),
  spreadsheetId: z.string().min(1).max(200),
  spreadsheetName: z.string().max(300).optional(),
  tabTitle: z.string().min(1).max(200),
  headerRow: z.number().int().min(1).max(100),
  columns: z.array(spreadsheetColumnInputSchema).min(1).max(1000),
});

const createFromExcelInputSchema = z.object({
  formName: z.string().trim().min(1).max(200),
  fileName: z.string().min(1).max(255),
  fileBase64: z.string().min(1).max(8_000_000),
  tabTitle: z.string().min(1).max(200),
  headerRow: z.number().int().min(1).max(100),
  columns: z.array(spreadsheetColumnInputSchema).min(1).max(1000),
});

const formIdInputSchema = z.object({ formId: z.string().min(1) });

export const spreadsheetRouter = createTRPCRouter({
  previewGoogleSheet: orgPermissionProcedure({ form: ["create"] })
    .input(previewInputSchema)
    .mutation(async ({ ctx, input }) => {
      await enforceRateLimit.COMMON(ctx.userId);
      try {
        const connection = await getUserGoogleConnection(ctx, ctx.userId);
        return await withGoogleSheetsClient(ctx, connection, (client) =>
          parseGoogleSheetForPreview({
            client,
            spreadsheetId: input.spreadsheetId,
            tabName: input.tabName,
            headerRow: input.headerRow,
          }),
        );
      } catch (error) {
        throw spreadsheetError(error);
      }
    }),

  previewExcel: orgPermissionProcedure({ form: ["create"] })
    .input(excelPreviewInputSchema)
    .mutation(async ({ ctx, input }) => {
      await enforceRateLimit.COMMON(ctx.userId);
      try {
        const buffer = decodeExcelFile(input.fileBase64, input.fileName);
        return await parseExcelForPreview({
          buffer,
          tabName: input.tabName,
          headerRow: input.headerRow,
        });
      } catch (error) {
        throw spreadsheetError(error);
      }
    }),

  createFromGoogleSheet: orgPermissionProcedure({ form: ["create"] })
    .input(createFromGoogleSheetInputSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const connection = await getUserGoogleConnection(ctx, ctx.userId);
        const built = buildSpreadsheetForm({ columns: input.columns });

        const tab = await withGoogleSheetsClient(
          ctx,
          connection,
          async (client) => {
            const metadata = await client.getMetadata(input.spreadsheetId);
            const tab = metadata.tabs.find(
              (candidate) => candidate.title === input.tabTitle,
            );

            if (!tab) {
              throw new SpreadsheetValidationError(
                "invalid_file",
                `The tab "${input.tabTitle}" was not found in this Google Sheet.`,
              );
            }

            const lastColumnIndex = Math.max(
              ...input.columns.map((column) => column.columnIndex),
            );
            const headerRows = await client.readRows({
              spreadsheetId: input.spreadsheetId,
              tabTitle: tab.title,
              startRow: input.headerRow,
              endRow: input.headerRow,
              lastColumn: columnIndexToLetter(lastColumnIndex),
            });

            assertSpreadsheetHeaderMatches({
              columns: input.columns,
              actualHeader: headerRows[0] ?? [],
            });

            return tab;
          },
        );

        const defaults = buildSpreadsheetFormDefaults({
          formName: input.formName,
          selectedHeaders: built.selectedHeaders,
          sourceLabel: `the "${tab.title}" tab of "${input.spreadsheetName || "Google Sheet"}"`,
        });

        const savedForm = await createForm(ctx, {
          ...defaults,
          organizationId: ctx.orgId,
          isPublished: true,
          formFields: built.formFields,
          formFieldsOrders: [],
        } as unknown as CreateFormInput);

        try {
          const fieldIds =
            savedForm.formFields[0]?.map((field) => field.id) ?? [];
          const mapping = attachFieldIdsToMapping({
            mapping: built.mapping,
            fieldIdsInOrder: fieldIds,
          });

          await ctx.db.insert(formSpreadsheet).values({
            formId: savedForm.id,
            organizationId: ctx.orgId,
            sourceType: "google_sheet",
            spreadsheetId: input.spreadsheetId,
            spreadsheetName: input.spreadsheetName,
            tabTitle: tab.title,
            sheetId: tab.sheetId,
            integrationId: connection.id,
            headerRow: input.headerRow,
            columnMapping: mapping,
          });
        } catch (error) {
          try {
            await ctx.db
              .delete(form)
              .where(
                and(
                  eq(form.id, savedForm.id),
                  eq(form.organizationId, ctx.orgId),
                ),
              );
          } catch {
            // Keep the original error. The form can still be deleted manually.
          }
          throw error;
        }

        return { id: savedForm.id };
      } catch (error) {
        throw spreadsheetError(error);
      }
    }),

  createFromExcel: orgPermissionProcedure({ form: ["create"] })
    .input(createFromExcelInputSchema)
    .mutation(async ({ ctx, input }) => {
      let storedPath: string | undefined;

      try {
        const buffer = decodeExcelFile(input.fileBase64, input.fileName);
        const preview = await parseExcelForPreview({
          buffer,
          tabName: input.tabTitle,
          headerRow: input.headerRow,
        });

        assertSpreadsheetHeaderMatches({
          columns: input.columns,
          actualHeader:
            preview.columns.length > 0
              ? buildActualHeaderFromPreview(preview.columns)
              : [],
        });

        const built = buildSpreadsheetForm({ columns: input.columns });
        const upload = await fileStorageService.uploadSpreadsheetSource({
          file: {
            name: input.fileName,
            size: buffer.length,
            buffer,
          },
          organizationId: ctx.orgId,
        });
        storedPath = upload.storedPath;

        const defaults = buildSpreadsheetFormDefaults({
          formName: input.formName,
          selectedHeaders: built.selectedHeaders,
          sourceLabel: `a filled copy of the uploaded "${input.fileName}" workbook`,
        });

        const savedForm = await createForm(ctx, {
          ...defaults,
          organizationId: ctx.orgId,
          isPublished: true,
          formFields: built.formFields,
          formFieldsOrders: [],
        } as unknown as CreateFormInput);

        try {
          const fieldIds =
            savedForm.formFields[0]?.map((field) => field.id) ?? [];
          const mapping = attachFieldIdsToMapping({
            mapping: built.mapping,
            fieldIdsInOrder: fieldIds,
          });

          await ctx.db.insert(formSpreadsheet).values({
            formId: savedForm.id,
            organizationId: ctx.orgId,
            sourceType: "excel_upload",
            tabTitle: input.tabTitle,
            headerRow: input.headerRow,
            excelFileName: input.fileName,
            excelStoredPath: upload.storedPath,
            excelFileSize: upload.fileSize,
            columnMapping: mapping,
          });
        } catch (error) {
          try {
            await ctx.db
              .delete(form)
              .where(
                and(
                  eq(form.id, savedForm.id),
                  eq(form.organizationId, ctx.orgId),
                ),
              );
          } catch {
            // Keep the original error. The file cleanup below still runs.
          }
          throw error;
        }

        return { id: savedForm.id };
      } catch (error) {
        if (storedPath) {
          try {
            await fileStorageService.deleteFile(storedPath);
          } catch {
            // The form was not created, so an orphaned upload is preferable to
            // hiding the original error from the owner.
          }
        }
        throw spreadsheetError(error);
      }
    }),

  getForForm: orgProtectedProcedure
    .input(formIdInputSchema)
    .query(async ({ ctx, input }) => {
      await assertFormInOrg(ctx, input.formId);

      const source = await ctx.db.query.formSpreadsheet.findFirst({
        where: eq(formSpreadsheet.formId, input.formId),
      });

      if (!source) return null;

      const failedSyncs = await ctx.db.query.formSpreadsheetSync.findMany({
        where: and(
          eq(formSpreadsheetSync.formSpreadsheetId, source.id),
          eq(formSpreadsheetSync.status, "failed"),
        ),
        with: {
          conversation: {
            columns: {
              id: true,
              name: true,
              createdAt: true,
            },
          },
        },
        orderBy: (table, { desc }) => [desc(table.updatedAt)],
        limit: 20,
      });

      const connection = source.integrationId
        ? await getGoogleConnectionById(ctx, source.integrationId)
        : undefined;

      return {
        id: source.id,
        sourceType: source.sourceType,
        spreadsheetId: source.spreadsheetId,
        spreadsheetName: source.spreadsheetName,
        tabTitle: source.tabTitle,
        headerRow: source.headerRow,
        excelFileName: source.excelFileName,
        // A connection stops working once its owner leaves the organization.
        hasGoogleConnection: await isOrganizationMember(
          ctx.orgId,
          connection?.userId,
          ctx,
        ),
        selectedColumnCount: source.columnMapping.filter(
          (column) => column.selected,
        ).length,
        lastSyncError: source.lastSyncError,
        lastSyncErrorAt: source.lastSyncErrorAt,
        failedSyncs: failedSyncs.map((sync) => ({
          id: sync.id,
          conversationId: sync.conversationId,
          conversationName: sync.conversation?.name ?? "Conversation",
          error: sync.error,
          updatedAt: sync.updatedAt,
        })),
      };
    }),

  retryFailedSyncs: orgPermissionProcedure({ integration: ["manage"] })
    .input(formIdInputSchema)
    .mutation(async ({ ctx, input }) => {
      await enforceRateLimit.CORE_EDIT(ctx.userId);
      await assertFormInOrg(ctx, input.formId);

      const source = await ctx.db.query.formSpreadsheet.findFirst({
        where: eq(formSpreadsheet.formId, input.formId),
      });

      if (!source || source.sourceType !== "google_sheet") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "This form is not connected to a Google Sheet.",
        });
      }

      const failedSyncs = await ctx.db.query.formSpreadsheetSync.findMany({
        where: and(
          eq(formSpreadsheetSync.formSpreadsheetId, source.id),
          eq(formSpreadsheetSync.status, "failed"),
        ),
        limit: 50,
      });

      let succeeded = 0;
      let failed = 0;

      for (const sync of failedSyncs) {
        const conversation = await ctx.db.query.conversation.findFirst({
          where: (conversation, { eq }) =>
            eq(conversation.id, sync.conversationId),
        });

        if (!conversation) {
          failed++;
          continue;
        }

        const result = await syncConversationToSpreadsheet(conversation, ctx, {
          retriedBy: ctx.userId,
        });

        if (result.status === "success") succeeded++;
        if (result.status === "failed") failed++;
      }

      return { retried: failedSyncs.length, succeeded, failed };
    }),
});

function decodeExcelFile(fileBase64: string, fileName: string): Buffer {
  const normalizedName = fileName.trim().toLowerCase();
  if (!normalizedName.endsWith(".xlsx")) {
    throw new SpreadsheetValidationError(
      "invalid_file",
      "Upload an Excel workbook in .xlsx format. .xls, .xlsm, .csv and Google Sheets exports in other formats are not supported yet.",
    );
  }

  const base64 = fileBase64.includes(",")
    ? fileBase64.slice(fileBase64.indexOf(",") + 1)
    : fileBase64;

  let buffer: Buffer;
  try {
    buffer = Buffer.from(base64, "base64");
  } catch {
    throw new SpreadsheetValidationError(
      "invalid_file",
      "We could not read this file. Upload a valid .xlsx spreadsheet.",
    );
  }

  if (buffer.length === 0) {
    throw new SpreadsheetValidationError(
      "invalid_file",
      "The uploaded file is empty.",
    );
  }

  if (buffer.length > MAX_EXCEL_FILE_SIZE) {
    throw new SpreadsheetValidationError(
      "invalid_file",
      "The file is larger than 5 MB. Upload a smaller .xlsx file.",
    );
  }

  if (buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
    throw new SpreadsheetValidationError(
      "invalid_file",
      "This file is not a valid .xlsx workbook.",
    );
  }

  if (buffer.includes(Buffer.from("vbaProject.bin"))) {
    throw new SpreadsheetValidationError(
      "invalid_file",
      "This workbook contains macros. Upload a macro-free .xlsx file.",
    );
  }

  return buffer;
}

function buildActualHeaderFromPreview(
  columns: Array<{ columnIndex: number; headerText: string }>,
): string[] {
  const width = Math.max(...columns.map((column) => column.columnIndex)) + 1;
  const header = new Array<string>(width).fill("");
  for (const column of columns) {
    header[column.columnIndex] = column.headerText;
  }
  return header;
}

function spreadsheetError(error: unknown): TRPCError {
  if (error instanceof TRPCError) return error;

  if (isRateLimitError(error)) {
    return error as unknown as TRPCError;
  }

  if (error instanceof SpreadsheetValidationError) {
    return new TRPCError({ code: "BAD_REQUEST", message: error.message });
  }

  const maybeGoogleError = error as {
    code?: number | string;
    response?: { status?: number };
    message?: string;
  };
  const status =
    typeof maybeGoogleError.code === "number"
      ? maybeGoogleError.code
      : maybeGoogleError.response?.status;

  if (status === 403) {
    return new TRPCError({
      code: "FORBIDDEN",
      message:
        "Google denied access to this spreadsheet. Choose the file again in the Google Picker, or reconnect Google Sheets in Settings → Integrations.",
    });
  }

  if (status === 404) {
    return new TRPCError({
      code: "NOT_FOUND",
      message: "This Google Sheet was not found. Check that it still exists.",
    });
  }

  return new TRPCError({
    code: "BAD_REQUEST",
    message:
      error instanceof PublicError
        ? error.message
        : "Could not read the spreadsheet.",
  });
}
