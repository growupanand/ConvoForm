import { date, integer, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";

import { getBaseSchema } from "../base";

/**
 * How many times per UTC day an organization with its own AI key fell back to
 * ConvoForm's shared key. The daily cap is enforced on this row.
 */
export const aiFallbackUsage = pgTable(
  "AiFallbackUsage",
  {
    ...getBaseSchema(),
    organizationId: text("organizationId").notNull(),
    day: date("day", { mode: "string" }).notNull(),
    callCount: integer("callCount").default(0).notNull(),
  },
  (table) => [
    uniqueIndex("uq_ai_fallback_usage_org_day").on(
      table.organizationId,
      table.day,
    ),
  ],
);

export type AiFallbackUsage = typeof aiFallbackUsage.$inferSelect;
