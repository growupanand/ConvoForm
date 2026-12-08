import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { getBaseSchema } from "../base";
import { form } from "../forms/form";
import type { FormVersionSnapshot } from "./snapshot";

/**
 * An immutable published snapshot of a form. The live `Form` + `FormField`
 * rows remain the draft; these rows are what respondents are served.
 */
export const formVersion = pgTable(
  "FormVersion",
  {
    ...getBaseSchema(),
    formId: text("formId")
      .notNull()
      .references(() => form.id, { onDelete: "cascade", onUpdate: "cascade" }),
    versionNumber: integer("versionNumber").notNull(),
    publishedAt: timestamp("publishedAt").defaultNow().notNull(),
    /** User id of the admin who published this version. */
    publishedBy: text("publishedBy").notNull(),
    snapshot: jsonb("snapshot").$type<FormVersionSnapshot>().notNull(),
    /** Canonical hash of `snapshot`, used for draft dirty detection. */
    snapshotHash: text("snapshotHash").notNull(),
  },
  (table) => [
    uniqueIndex("form_version_number_unique").on(
      table.formId,
      table.versionNumber,
    ),
    index("idx_form_version_form_id").on(table.formId),
  ],
);

export type FormVersionRow = typeof formVersion.$inferSelect;
