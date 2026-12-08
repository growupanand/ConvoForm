import { createInsertSchema, createSelectSchema } from "drizzle-zod";

import { formVersion } from "./formVersion";
import { formVersionSnapshotSchema } from "./snapshot";

export const insertFormVersionSchema = createInsertSchema(formVersion, {
  snapshot: formVersionSnapshotSchema,
});

export const selectFormVersionSchema = createSelectSchema(formVersion, {
  snapshot: formVersionSnapshotSchema,
});
