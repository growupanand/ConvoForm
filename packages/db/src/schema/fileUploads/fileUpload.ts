import {
  boolean,
  integer,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { getBaseSchema } from "../base";

export const fileUpload = pgTable("FileUpload", {
  ...getBaseSchema(),

  // File metadata
  originalName: text("originalName").notNull(),
  storedName: text("storedName").notNull(),
  storedPath: text("storedPath").notNull(),
  /** Browser-generated poster image. Null for older videos. */
  thumbnailPath: text("thumbnailPath"),
  mimeType: text("mimeType").notNull(),
  fileSize: integer("fileSize").notNull(), // in bytes

  // Relations
  organizationId: text("organizationId").notNull(),
  formId: text("formId").notNull(),
  conversationId: text("conversationId"), // nullable - file might be uploaded before conversation is created

  // Expiry and status
  /**
   * Documents expire after 30 days. Answered videos are kept until deleted
   * (NULL); uploads that are never submitted get a short retention window.
   */
  expiresAt: timestamp("expiresAt"),
  isDeleted: boolean("isDeleted").default(false).notNull(),

  /** Client-reported video duration. Informational; never trusted as a limit. */
  durationSeconds: integer("durationSeconds"),

  // Download tracking
  downloadCount: integer("downloadCount").default(0).notNull(),
  lastDownloadedAt: timestamp("lastDownloadedAt"),
});
