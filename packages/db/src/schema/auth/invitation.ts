import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";

import { organization } from "../organizations/organization";
import { user } from "../users/user";

export const invitation = pgTable(
  "Invitation",
  {
    id: text("id").primaryKey(),
    organizationId: text("organizationId")
      .notNull()
      .references(() => organization.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    email: text("email").notNull(),
    role: text("role"),
    status: text("status").default("pending").notNull(),
    expiresAt: timestamp("expiresAt").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    inviterId: text("inviterId")
      .notNull()
      .references(() => user.id, { onDelete: "cascade", onUpdate: "cascade" }),
  },
  (table) => [
    index("idx_invitation_organization_id").on(table.organizationId),
    index("idx_invitation_email").on(table.email),
  ],
);
