import {
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import type { z } from "zod/v4";

export const organizationMember = pgTable(
  "OrganizationMember",
  {
    id: text("id").primaryKey(),
    role: text("role").default("member").notNull(),
    userId: text("userId").notNull(),
    organizationId: text("organizationId").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull(),
  },
  (table) => [
    index("idx_organization_member_user_id").on(table.userId),
    index("idx_organization_member_organization_id").on(table.organizationId),
    uniqueIndex("uq_organization_member_user_org").on(
      table.userId,
      table.organizationId,
    ),
  ],
);

export const insertOrganizationMemberSchema =
  createInsertSchema(organizationMember);
export const selectOrganizationMemberSchema =
  createSelectSchema(organizationMember);

export type OrganizationMember = z.infer<typeof selectOrganizationMemberSchema>;
