import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";
import {
  PHOTO_MIME_TYPE_HEIC,
  PHOTO_MIME_TYPE_HEIF,
} from "../formFields/photo";
import {
  VIDEO_ALLOWED_MIME_TYPES,
  VIDEO_REPORTED_DURATION_MAX_SECONDS,
} from "../formFields/video";
import { fileUpload } from "./fileUpload";

/**
 * Schema for inserting a new file upload record.
 *
 * Video rows accept the video MIME allow-list and a 50 MB ceiling. Document
 * uploads are still enforced at 5 MB by the file upload route, not here, so
 * this schema can describe both kinds of rows.
 */
export const insertFileUploadSchema = createInsertSchema(fileUpload, {
  originalName: z.string().min(1).max(255),
  storedName: z.string().min(1).max(255),
  storedPath: z.string().min(1).max(500),
  mimeType: z.enum([
    "image/jpeg",
    "image/jpg",
    "application/pdf",
    PHOTO_MIME_TYPE_HEIC,
    PHOTO_MIME_TYPE_HEIF,
    ...VIDEO_ALLOWED_MIME_TYPES,
  ]),
  fileSize: z
    .number()
    .min(1)
    .max(50 * 1024 * 1024), // 50MB video ceiling; documents stay at 5MB in the route
  organizationId: z.string().min(1),
  formId: z.string().min(1),
  conversationId: z.string().min(1).optional(),
  expiresAt: z.coerce.date().nullable().optional(),
  durationSeconds: z
    .number()
    .int()
    .min(0)
    .max(VIDEO_REPORTED_DURATION_MAX_SECONDS)
    .optional(),
});

/**
 * Schema for selecting/retrieving file upload records
 */
export const selectFileUploadSchema = createSelectSchema(fileUpload);

/**
 * Schema for updating a file upload record
 */
export const updateFileUploadSchema = insertFileUploadSchema
  .omit({
    organizationId: true,
    formId: true,
  })
  .extend({
    id: z.string().min(1),
  });

/**
 * Schema for patching a file upload record (partial update)
 */
export const patchFileUploadSchema = updateFileUploadSchema.partial().extend({
  id: z.string().min(1),
});

// --- EXPORTED TYPES ---
export type FileUpload = z.infer<typeof selectFileUploadSchema>;
export type InsertFileUpload = z.infer<typeof insertFileUploadSchema>;
export type UpdateFileUpload = z.infer<typeof updateFileUploadSchema>;
export type PatchFileUpload = z.infer<typeof patchFileUploadSchema>;
