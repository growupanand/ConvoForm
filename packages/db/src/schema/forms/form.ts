import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { getBaseSchema } from "../base";
import {
  DEFAULT_FORM_LABEL_SETTINGS,
  type FormLabelSettings,
} from "./labelSettings";
import { DEFAULT_LANGUAGE, type LanguageCode } from "./languages";
import { DEFAULT_FORM_TONE, type FormTone } from "./tone";
import type { FormTranslations } from "./translations";

export const ANSWER_CHECK_PROVIDERS = [
  "none",
  "cloudflare-clef",
  "llm",
] as const;

export type AnswerCheckProvider = (typeof ANSWER_CHECK_PROVIDERS)[number];

export const DEFAULT_ANSWER_CHECK_PROVIDER: AnswerCheckProvider = "none";

export const answerCheckProviderEnum = pgEnum(
  "answerCheckProvider",
  ANSWER_CHECK_PROVIDERS,
);

export const form = pgTable(
  "Form",
  {
    ...getBaseSchema(),
    name: text("name").notNull(),
    overview: text("overview").notNull(),
    /** How the AI should sound in respondent-facing text. */
    tone: jsonb("tone").$type<FormTone>().default(DEFAULT_FORM_TONE).notNull(),
    welcomeScreenTitle: text("welcomeScreenTitle").notNull(),
    welcomeScreenMessage: text("welcomeScreenMessage").notNull(),
    welcomeScreenCTALabel: text("welcomeScreenCTALabel").notNull(),
    isPublished: boolean("isPublished").default(true).notNull(),
    publishedAt: timestamp("publishedAt").defaultNow(),

    userId: text("userId").notNull(),
    organizationId: text("organizationId").notNull(),
    isAIGenerated: boolean("isAIGenerated").default(false).notNull(),
    showOrganizationName: boolean("showOrganizationName")
      .default(false)
      .notNull(),
    organizationName: text("organizationName"),
    showOrganizationLogo: boolean("showOrganizationLogo")
      .default(false)
      .notNull(),
    organizationLogoUrl: text("organizationLogoUrl"),
    showCustomEndScreenMessage: boolean("showCustomEndScreenMessage")
      .default(false)
      .notNull(),
    customEndScreenMessage: text("customEndScreenMessage"),
    formFieldsOrders: text("formFieldsOrders")
      .array()
      .default(sql`'{}'::text[]`)
      .notNull(),
    endScreenCTAUrl: text("endScreenCTAUrl"),
    endScreenCTALabel: text("endScreenCTALabel"),
    googleFormId: text("googleFormId"),
    /**
     * URL parameter names the owner declared on this form. Values are captured
     * on the submission metadata when a respondent starts the form from a link
     * that contains them.
     */
    hiddenFields: text("hiddenFields")
      .array()
      .default(sql`'{}'::text[]`)
      .notNull(),
    answerCheckProvider: answerCheckProviderEnum("answerCheckProvider")
      .default(DEFAULT_ANSWER_CHECK_PROVIDER)
      .notNull(),
    labelSettings: jsonb("labelSettings")
      .$type<FormLabelSettings>()
      .default(DEFAULT_FORM_LABEL_SETTINGS)
      .notNull(),
    /**
     * The language the owner wrote the form in. Respondent-visible content is
     * stored in this language; translations are keyed by the other languages.
     */
    defaultLanguage: text("defaultLanguage")
      .$type<LanguageCode>()
      .default(DEFAULT_LANGUAGE)
      .notNull(),
    /** Additional languages enabled for respondents; never the default. */
    enabledLanguages: text("enabledLanguages")
      .array()
      .$type<LanguageCode[]>()
      .default(sql`'{}'::text[]`)
      .notNull(),
    /** Per-language translations of owner-authored content. */
    translations: jsonb("translations")
      .$type<FormTranslations>()
      .default({})
      .notNull(),
  },
  (form) => [
    index("idx_form_org").on(form.organizationId),
    index("idx_form_user_id").on(form.userId),
    index("idx_form_published")
      .on(form.isPublished)
      .where(sql`${form.isPublished} = true`),
    index("idx_form_org_published").on(form.organizationId, form.isPublished),
  ],
);
