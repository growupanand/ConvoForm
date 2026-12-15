import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { colorCodeSchema } from "../lib";
import { formDesign } from "./formDesigns";
import { formDesignThemePatchSchema, formDesignThemeSchema } from "./theme";

export const screenTypeSchema = z.enum([
  "landing-screen",
  "questions-screen",
  "ending-screen",
  "default-screen",
]);

export const insertFormDesignSchema = createInsertSchema(formDesign, {
  backgroundColor: colorCodeSchema,
  fontColor: colorCodeSchema,
}).extend({
  theme: formDesignThemeSchema.nullable().optional(),
});

export const selectFormDesignSchema = createSelectSchema(formDesign, {
  backgroundColor: colorCodeSchema,
  fontColor: colorCodeSchema,
}).extend({
  theme: formDesignThemeSchema.nullable(),
});

export const updateFormDesignSchema = insertFormDesignSchema.extend({});

export const patchFormDesignSchema = insertFormDesignSchema
  .partial()
  .extend({
    id: z.string().min(1),
    theme: formDesignThemePatchSchema.nullable().optional(),
  })
  .strict();

export type FormDesign = z.infer<typeof selectFormDesignSchema>;

export const formDesignRenderSchema = z.object({
  backgroundColor: colorCodeSchema,
  fontColor: colorCodeSchema,
  theme: formDesignThemeSchema,
});

export type FormDesignRenderSchema = z.infer<typeof formDesignRenderSchema>;
