import type { Conversation } from "@convoform/db/src/schema";
import type { SpreadsheetColumnMapping } from "@convoform/db/src/schema";

import { formatFieldValueForExport } from "../videoAnswer";
import { normalizeCell } from "./columns";
import { getTrackingValueKey, resolveTrackingColumns } from "./tracking";

/**
 * Builds one row object per finished, non-preview conversation. Field ids are
 * the keys so renamed fields stay tied to their spreadsheet column. Hidden
 * field columns use a `tracking:<columnIndex>` key.
 */
export function buildExcelRows(
  conversations: Conversation[],
  mapping: SpreadsheetColumnMapping[],
  options: { hiddenFields?: readonly string[] | null } = {},
): Array<Record<string, string>> {
  const selectedFieldIds = new Set(
    mapping.flatMap((entry) =>
      entry.selected && entry.formFieldId ? [entry.formFieldId] : [],
    ),
  );
  const trackingColumns = resolveTrackingColumns({
    mapping,
    hiddenFields: options.hiddenFields,
  });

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
        values[field.id] = normalizeCell(
          formatFieldValueForExport(
            field.fieldValue,
            field.fieldConfiguration?.inputType,
          ),
        );
      }

      const trackingParams = conversation.metaData?.trackingParams ?? {};
      for (const column of trackingColumns) {
        values[getTrackingValueKey(column.columnIndex)] = normalizeCell(
          trackingParams[column.hiddenFieldName],
        );
      }

      return values;
    });
}
