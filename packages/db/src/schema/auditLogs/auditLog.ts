import { index, jsonb, pgTable, text } from "drizzle-orm/pg-core";

import { getBaseSchema } from "../base";

/**
 * Append-only record of who did what: sign-ins, team changes, deletions,
 * exports and connections.
 *
 * Nothing here has a foreign key on purpose. Deleting a person, a form or an
 * organization must not delete the record of it. Answers, secrets and names are
 * never written here, only ids. AI keys have their own `AiProviderAudit`.
 */
export const auditLog = pgTable(
  "AuditLog",
  {
    ...getBaseSchema(),
    /** Empty for actions outside an organization, such as signing in. */
    organizationId: text("organizationId"),
    /** Who did it. */
    userId: text("userId"),
    /** For example `form.delete` or `auth.signIn`. */
    action: text("action").notNull(),
    /** The id of what was changed. */
    targetId: text("targetId"),
    details: jsonb("details").$type<Record<string, string | boolean>>(),
  },
  (table) => [
    index("idx_audit_log_org_created_at").on(
      table.organizationId,
      table.createdAt,
    ),
    index("idx_audit_log_user_created_at").on(table.userId, table.createdAt),
  ],
);

export type NewAuditLog = typeof auditLog.$inferInsert;
