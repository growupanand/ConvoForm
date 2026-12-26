import { date, integer, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";

import { getBaseSchema } from "../base";

/**
 * How many responses an organization without its own AI key started per UTC
 * day. The daily allowance is enforced on this row and not by counting
 * conversations, so deleting responses can't free it up.
 */
export const aiConversationUsage = pgTable(
  "AiConversationUsage",
  {
    ...getBaseSchema(),
    organizationId: text("organizationId").notNull(),
    day: date("day", { mode: "string" }).notNull(),
    startedCount: integer("startedCount").default(0).notNull(),
  },
  (table) => [
    uniqueIndex("uq_ai_conversation_usage_org_day").on(
      table.organizationId,
      table.day,
    ),
  ],
);

export type AiConversationUsage = typeof aiConversationUsage.$inferSelect;
