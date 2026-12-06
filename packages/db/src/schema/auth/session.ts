import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";

import { user } from "../users/user";

export const session = pgTable(
  "Session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expiresAt").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull(),
    ipAddress: text("ipAddress"),
    userAgent: text("userAgent"),
    userId: text("userId")
      .notNull()
      .references(() => user.id, { onDelete: "cascade", onUpdate: "cascade" }),
    activeOrganizationId: text("activeOrganizationId"),
  },
  (table) => [index("idx_session_user_id").on(table.userId)],
);
