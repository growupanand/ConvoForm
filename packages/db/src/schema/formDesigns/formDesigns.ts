import { jsonb, pgEnum, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";

import { getBaseSchema } from "../base";
import { form } from "../forms/form";
import { DEFAULT_FORM_DESIGN, FORM_SECTIONS_ENUMS } from "./constants";
import type { FormDesignTheme } from "./theme";

export const formSectionsEnum = pgEnum("formsectionsenum", [
  FORM_SECTIONS_ENUMS.landingScreen,
  FORM_SECTIONS_ENUMS.questionsScreen,
  FORM_SECTIONS_ENUMS.endingScreen,
]);

export const formDesign = pgTable(
  "FormDesign",
  {
    ...getBaseSchema(),
    screenType: formSectionsEnum("screenType").notNull(),
    backgroundColor: text("backgroundColor")
      .notNull()
      .default(DEFAULT_FORM_DESIGN.backgroundColor),
    fontColor: text("fontColor")
      .notNull()
      .default(DEFAULT_FORM_DESIGN.fontColor),
    formId: text("formId")
      .notNull()
      .references(() => form.id, { onDelete: "cascade", onUpdate: "cascade" }),
    organizationId: text("organizationId").notNull(),
    theme: jsonb("theme").$type<FormDesignTheme | null>(),
  },
  (table) => [
    uniqueIndex("form_design_form_screen_unique").on(
      table.formId,
      table.screenType,
    ),
  ],
);
