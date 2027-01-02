import { type NewAuditLog, auditLog } from "@convoform/db/src/schema";
import type { ActionContext } from "../types/actionContextType";
import { describeErrorForLog } from "./publicError";

/**
 * tRPC procedures that are written to the audit log after they succeed:
 * deletions, exports, publishing and connections to other services.
 */
export const AUDITED_PROCEDURES: ReadonlySet<string> = new Set([
  "channelConnection.assignForm",
  "channelConnection.create",
  "channelConnection.delete",
  "channelConnection.unassignForm",
  "channelConnection.update",
  "conversation.recordExport",
  "fileUpload.deleteFile",
  "fileUpload.getDownloadUrl",
  "form.delete",
  "form.publish",
  "form.updateIsPublished",
  "integration.callback",
  "integration.disconnect",
  "integration.manage",
  "photo.delete",
  "video.delete",
  "video.getDownloadUrl",
  "webhookEndpoint.create",
  "webhookEndpoint.delete",
  "webhookEndpoint.rotateSecret",
  "webhookEndpoint.setEnabled",
]);

/** Input fields that name what was changed, most specific first. */
const TARGET_FIELDS = ["id", "fileId", "endpointId", "formId", "provider"];

/** Input fields that are safe and useful to keep. */
const DETAIL_FIELDS = ["enabled", "isPublished", "formId", "provider"];

/** Adds a row. A failed write is reported but never undoes the action. */
export async function recordAuditLog(
  entry: NewAuditLog,
  ctx: Pick<ActionContext, "db">,
): Promise<void> {
  try {
    await ctx.db.insert(auditLog).values(entry);
  } catch (error) {
    console.error(
      `Could not write the audit log for ${entry.action}:`,
      describeErrorForLog(error),
    );
  }
}

/** Picks ids and switches from a procedure's input, and nothing else. */
export function describeAuditedInput(
  input: unknown,
): Pick<NewAuditLog, "targetId" | "details"> {
  const fields = (input && typeof input === "object" ? input : {}) as Record<
    string,
    unknown
  >;

  const targetField = TARGET_FIELDS.find(
    (name) => typeof fields[name] === "string",
  );
  const details: Record<string, string | boolean> = {};
  for (const name of DETAIL_FIELDS) {
    const value = fields[name];
    if (
      name !== targetField &&
      (typeof value === "string" || typeof value === "boolean")
    ) {
      details[name] = value;
    }
  }

  return {
    targetId: targetField ? String(fields[targetField]) : null,
    details: Object.keys(details).length > 0 ? details : null,
  };
}
