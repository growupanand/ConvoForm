import { type SQL, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

type ConversationMetaDataSource = {
  metaData: AnyPgColumn;
};

/**
 * SQL predicate matching conversations that are not owner previews.
 *
 * Editor previews store `metaData.isOwnerPreview = true` and must be treated
 * as non-responses everywhere responses are counted, listed or exported.
 * Missing metadata or any other value counts as a real response.
 */
export function notOwnerPreview(table: ConversationMetaDataSource): SQL {
  return sql`${table.metaData}->>'isOwnerPreview' is distinct from 'true'`;
}
