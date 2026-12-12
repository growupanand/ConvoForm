import { z } from "zod/v4";

/**
 * Shared Video field definitions.
 *
 * This module is imported by the editor, the respondent UI, the API and the
 * conversation engine. Keep it free of React, Node and storage imports so it
 * stays safe to bundle for the browser.
 */

export const VIDEO_MIN_DURATION_SECONDS = 15;
export const VIDEO_MAX_DURATION_SECONDS = 180;
export const VIDEO_DEFAULT_DURATION_SECONDS = 60;
/** Sanity bound for client-reported duration; the snapshot max is enforced separately. */
export const VIDEO_REPORTED_DURATION_MAX_SECONDS = 300;

export const VIDEO_MIME_TYPE_MP4 = "video/mp4";
export const VIDEO_MIME_TYPE_WEBM = "video/webm";
export const VIDEO_MIME_TYPE_QUICKTIME = "video/quicktime";

export const VIDEO_THUMBNAIL_MIME_TYPE_JPEG = "image/jpeg";
export const VIDEO_THUMBNAIL_MIME_TYPE_WEBP = "image/webp";

export const VIDEO_THUMBNAIL_ALLOWED_MIME_TYPES = [
  VIDEO_THUMBNAIL_MIME_TYPE_JPEG,
  VIDEO_THUMBNAIL_MIME_TYPE_WEBP,
] as const;

export type VideoThumbnailMimeType =
  (typeof VIDEO_THUMBNAIL_ALLOWED_MIME_TYPES)[number];

export const VIDEO_ALLOWED_MIME_TYPES = [
  VIDEO_MIME_TYPE_MP4,
  VIDEO_MIME_TYPE_WEBM,
  VIDEO_MIME_TYPE_QUICKTIME,
] as const;

export type VideoMimeType = (typeof VIDEO_ALLOWED_MIME_TYPES)[number];

export const VIDEO_LIMITS = {
  /** Hard maximum size of one recorded or uploaded video. */
  MAX_FILE_SIZE: 50 * 1024 * 1024,
  /** Total non-deleted video storage per organization (all time). */
  MAX_STORAGE_PER_ORG: 1024 * 1024 * 1024,
  /** The recorder stops at this fraction of MAX_FILE_SIZE. */
  SOFT_STOP_RATIO: 0.9,
  /** Presigned PUT lifetime. Mobile uploads can be slow. */
  UPLOAD_URL_EXPIRES_IN_SECONDS: 30 * 60,
  /** Presigned GET lifetime for playback. */
  PLAYBACK_URL_EXPIRES_IN_SECONDS: 15 * 60,
  /** Small poster generated in the browser; never the video itself. */
  MAX_THUMBNAIL_SIZE: 1024 * 1024,
  /** Presigned GET lifetime for the poster image. */
  THUMBNAIL_URL_EXPIRES_IN_SECONDS: 60 * 60,
  /**
   * An upload that is never submitted as an answer is removed after this
   * window. `validateVideoAnswer` clears the expiry once the answer is saved.
   */
  UNANSWERED_VIDEO_RETENTION_MS: 24 * 60 * 60 * 1000,
  ALLOWED_MIME_TYPES: VIDEO_ALLOWED_MIME_TYPES,
} as const;

export const VIDEO_ACCEPT_ATTRIBUTE = "video/*";

export const videoCameraEnum = z.enum(["user", "environment", "choice"]);
export type VideoCamera = z.infer<typeof videoCameraEnum>;

export const videoQualityEnum = z.enum(["standard", "hd"]);
export type VideoQuality = z.infer<typeof videoQualityEnum>;

/**
 * Admin-configurable video settings (v1).
 *
 * `maxDurationSeconds` is a best-effort limit: the in-browser recorder stops
 * at it, gallery files are checked on the client, and the server sanity-checks
 * the client-reported duration. The hard guarantees are size, mime type, magic
 * bytes and ownership.
 */
export const videoInputConfigSchema = z.object({
  helpText: z
    .string()
    .optional()
    .describe("Additional instructions shown below the video field"),
  maxDurationSeconds: z
    .number()
    .int()
    .min(VIDEO_MIN_DURATION_SECONDS)
    .max(VIDEO_MAX_DURATION_SECONDS)
    .default(VIDEO_DEFAULT_DURATION_SECONDS)
    .describe("Maximum clip length in seconds (15-180)"),
  camera: videoCameraEnum
    .default("choice")
    .describe("Preferred camera: front, back, or let the respondent choose"),
  allowGalleryUpload: z
    .boolean()
    .default(false)
    .describe("Allow picking an existing video from the gallery"),
  quality: videoQualityEnum
    .default("standard")
    .describe("Recording preset: standard 480p or HD 720p"),
});

export type VideoInputConfigSchema = z.infer<typeof videoInputConfigSchema>;

/**
 * Strip any codec parameter from a MIME type. `MediaRecorder` reports types
 * such as `video/webm;codecs=vp9,opus`; signatures and storage must use the
 * base type only.
 */
export function normalizeVideoMimeType(mimeType: string | null | undefined) {
  if (!mimeType) {
    return "";
  }

  return mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
}

export function isAllowedVideoMimeType(mimeType: string | null | undefined) {
  const normalized = normalizeVideoMimeType(mimeType);
  return (VIDEO_ALLOWED_MIME_TYPES as readonly string[]).includes(normalized);
}

export function isAllowedThumbnailMimeType(
  mimeType: string | null | undefined,
) {
  const normalized = normalizeVideoMimeType(mimeType);
  return (VIDEO_THUMBNAIL_ALLOWED_MIME_TYPES as readonly string[]).includes(
    normalized,
  );
}

/** File extension for a stored poster image. */
export function getThumbnailFileExtension(mimeType: string | null | undefined) {
  return normalizeVideoMimeType(mimeType) === VIDEO_THUMBNAIL_MIME_TYPE_WEBP
    ? "webp"
    : "jpg";
}

/** Sensible file extension for a stored video. */
export function getVideoFileExtension(mimeType: string | null | undefined) {
  const normalized = normalizeVideoMimeType(mimeType);

  if (normalized === VIDEO_MIME_TYPE_QUICKTIME) {
    return "mov";
  }

  if (normalized === VIDEO_MIME_TYPE_WEBM) {
    return "webm";
  }

  return "mp4";
}

/**
 * Rough size estimate shown to admins. Standard records at about 1 Mbps and
 * HD at about 2 Mbps, plus 64 kbps of audio.
 */
export function estimateVideoSizeBytes(
  durationSeconds: number,
  quality: VideoQuality,
) {
  const videoBitsPerSecond = quality === "hd" ? 2_000_000 : 1_000_000;
  const audioBitsPerSecond = 64_000;
  return Math.round(
    ((videoBitsPerSecond + audioBitsPerSecond) * durationSeconds) / 8,
  );
}

/**
 * Stable, authenticated link to a video answer. The route mints a fresh
 * presigned GET per click, so the link itself never expires.
 */
export function getVideoAnswerPath(fileId: string) {
  return `/api/video/${encodeURIComponent(fileId)}`;
}

/**
 * One place that turns a stored video file id into the link used by CSV,
 * spreadsheets, webhooks and emails.
 */
export function formatVideoAnswerForExport(
  fieldValue: string | null | undefined,
  inputType: string | undefined,
  baseUrl?: string,
) {
  const value = fieldValue ?? "";

  if (inputType !== "video" || !value) {
    return value;
  }

  const path = getVideoAnswerPath(value);
  return baseUrl ? `${baseUrl.replace(/\/$/, "")}${path}` : path;
}
