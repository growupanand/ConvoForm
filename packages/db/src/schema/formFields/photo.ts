import { z } from "zod/v4";

/**
 * Shared Photo field definitions.
 *
 * This module is imported by the editor, the respondent UI, the API and the
 * conversation engine. Keep it free of React, Node and storage imports so it
 * stays safe to bundle for the browser.
 */

export const PHOTO_MIME_TYPE_JPEG = "image/jpeg";
export const PHOTO_MIME_TYPE_PNG = "image/png";
export const PHOTO_MIME_TYPE_WEBP = "image/webp";
export const PHOTO_MIME_TYPE_HEIC = "image/heic";
export const PHOTO_MIME_TYPE_HEIF = "image/heif";

/** Formats a respondent may choose in the browser before client-side resize. */
export const PHOTO_INPUT_MIME_TYPES = [
  PHOTO_MIME_TYPE_JPEG,
  PHOTO_MIME_TYPE_PNG,
  PHOTO_MIME_TYPE_WEBP,
  PHOTO_MIME_TYPE_HEIC,
  PHOTO_MIME_TYPE_HEIF,
] as const;

/**
 * Formats accepted by the upload router. The browser converts JPEG, PNG and
 * WebP to JPEG before upload; HEIC/HEIF originals are only uploaded as a
 * fallback when the browser cannot decode them.
 */
export const PHOTO_UPLOAD_MIME_TYPES = [
  PHOTO_MIME_TYPE_JPEG,
  PHOTO_MIME_TYPE_HEIC,
  PHOTO_MIME_TYPE_HEIF,
] as const;

export type PhotoInputMimeType = (typeof PHOTO_INPUT_MIME_TYPES)[number];
export type PhotoUploadMimeType = (typeof PHOTO_UPLOAD_MIME_TYPES)[number];

export const photoSourceEnum = z.enum(["both", "camera", "upload"]);
export type PhotoSource = z.infer<typeof photoSourceEnum>;

export const photoCameraEnum = z.enum(["user", "environment", "choice"]);
export type PhotoCamera = z.infer<typeof photoCameraEnum>;

export const photoInputConfigSchema = z.object({
  helpText: z
    .string()
    .optional()
    .describe("Additional instructions shown below the photo field"),
  source: photoSourceEnum
    .default("both")
    .describe("Where the photo comes from: camera, upload, or both"),
  camera: photoCameraEnum
    .default("choice")
    .describe("Preferred camera: front, back, or let the respondent choose"),
});

export type PhotoInputConfigSchema = z.infer<typeof photoInputConfigSchema>;

export const PHOTO_LIMITS = {
  /** Server cap after client-side compression. */
  MAX_UPLOAD_SIZE: 10 * 1024 * 1024,
  /** Reject huge originals before decoding them in the browser. */
  MAX_INPUT_SIZE: 30 * 1024 * 1024,
  MAX_EDGE_PX: 2048,
  JPEG_QUALITY: 0.85,
  /** Total non-deleted photo storage per organization (all time). */
  MAX_STORAGE_PER_ORG: 1024 * 1024 * 1024,
  /**
   * An upload that is never submitted as an answer is removed after this
   * window. `validatePhotoAnswer` clears the expiry once the answer is saved.
   */
  UNANSWERED_PHOTO_RETENTION_MS: 24 * 60 * 60 * 1000,
} as const;

/** Presigned PUT lifetime. Mobile uploads can be slow. */
export const PHOTO_UPLOAD_URL_EXPIRES_IN_SECONDS = 30 * 60;
/** Presigned GET lifetime for viewing. */
export const PHOTO_VIEW_URL_EXPIRES_IN_SECONDS = 15 * 60;

export const PHOTO_ACCEPT_ATTRIBUTE = "image/*";

/** Explicit accept list for the gallery upload input; native capture keeps image/*. */
export const PHOTO_UPLOAD_ACCEPT_ATTRIBUTE =
  "image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif";

/** Final R2 prefix for answered and pending photos. */
export const PHOTO_STORED_PATH_PREFIX = "photos/";

export function normalizePhotoMimeType(mimeType: string | null | undefined) {
  if (!mimeType) {
    return "";
  }

  return mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
}

export function isAllowedPhotoInputMimeType(
  mimeType: string | null | undefined,
) {
  return (PHOTO_INPUT_MIME_TYPES as readonly string[]).includes(
    normalizePhotoMimeType(mimeType),
  );
}

export function isAllowedPhotoUploadMimeType(
  mimeType: string | null | undefined,
) {
  return (PHOTO_UPLOAD_MIME_TYPES as readonly string[]).includes(
    normalizePhotoMimeType(mimeType),
  );
}

export function isHeicOrHeifMimeType(mimeType: string | null | undefined) {
  const normalized = normalizePhotoMimeType(mimeType);
  return (
    normalized === PHOTO_MIME_TYPE_HEIC ||
    normalized === PHOTO_MIME_TYPE_HEIF ||
    normalized === "image/heic-sequence" ||
    normalized === "image/heif-sequence"
  );
}

export function getPhotoFileExtension(mimeType: string | null | undefined) {
  const normalized = normalizePhotoMimeType(mimeType);

  if (normalized === PHOTO_MIME_TYPE_HEIC) {
    return "heic";
  }

  if (normalized === PHOTO_MIME_TYPE_HEIF) {
    return "heif";
  }

  if (normalized === PHOTO_MIME_TYPE_PNG) {
    return "png";
  }

  if (normalized === PHOTO_MIME_TYPE_WEBP) {
    return "webp";
  }

  return "jpg";
}

/** Photo rows are identified by their final storage path, never by MIME type. */
export function isPhotoStoredPath(storedPath: string | null | undefined) {
  return (
    typeof storedPath === "string" &&
    storedPath.startsWith(PHOTO_STORED_PATH_PREFIX)
  );
}

/**
 * Stable, authenticated link to a photo answer. The route mints a fresh
 * presigned GET per click, so the link itself never expires.
 */
export function getPhotoAnswerPath(fileId: string) {
  return `/api/photo/${encodeURIComponent(fileId)}`;
}

/**
 * One place that turns a stored photo file id into the link used by CSV,
 * spreadsheets, webhooks and emails.
 */
export function formatPhotoAnswerForExport(
  fieldValue: string | null | undefined,
  inputType: string | undefined,
  baseUrl?: string,
) {
  const value = fieldValue ?? "";

  if (inputType !== "photo" || !value) {
    return value;
  }

  const path = getPhotoAnswerPath(value);
  return baseUrl ? `${baseUrl.replace(/\/$/, "")}${path}` : path;
}
