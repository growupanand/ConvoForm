import type { Conversation } from "@convoform/db/src/schema";
import type { SpreadsheetColumnMapping } from "@convoform/db/src/schema";

import { normalizeCell } from "./columns";

/**
 * Builds one row object per finished, non-preview conversation. Field ids are
 * the keys so renamed fields stay tied to their spreadsheet column.
 */
export function buildExcelRows(
  conversations: Conversation[],
  mapping: SpreadsheetColumnMapping[],
): Array<Record<string, string>> {
  const selectedFieldIds = new Set(
    mapping.flatMap((entry) =>
      entry.selected && entry.formFieldId ? [entry.formFieldId] : [],
    ),
  );

  return conversations
    .filter(
      (conversation) =>
        conversation.finishedAt != null &&
        conversation.metaData?.isOwnerPreview !== true,
    )
    .map((conversation) => {
      const values: Record<string, string> = {};
      for (const field of conversation.formFieldResponses) {
        if (!selectedFieldIds.has(field.id)) continue;
        values[field.id] = normalizeCell(field.fieldValue);
      }
      return values;
    });
}
