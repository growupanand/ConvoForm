import {
  VIDEO_MIME_TYPE_WEBM,
  VIDEO_THUMBNAIL_MIME_TYPE_JPEG,
  VIDEO_THUMBNAIL_MIME_TYPE_WEBP,
  normalizeVideoMimeType,
} from "@convoform/db/src/schema/formFields/video";

/**
 * Tiny magic-byte check used by `video.completeUpload`.
 *
 * - MP4/MOV containers start with a box whose type is `ftyp` at offset 4.
 * - WebM/Matroska starts with the EBML header `1A 45 DF A3`.
 *
 * This is deliberately shallow. We only need to reject an object whose
 * Content-Type was spoofed; it is not a full container parser.
 */
export function isValidVideoMagicBytes(
  bytes: Uint8Array | Buffer,
  mimeType: string,
): boolean {
  const normalized = normalizeVideoMimeType(mimeType);

  if (normalized === VIDEO_MIME_TYPE_WEBM) {
    return (
      bytes.length >= 4 &&
      bytes[0] === 0x1a &&
      bytes[1] === 0x45 &&
      bytes[2] === 0xdf &&
      bytes[3] === 0xa3
    );
  }

  // MP4 and QuickTime both use ISO base media file format boxes.
  return (
    bytes.length >= 8 &&
    bytes[4] === 0x66 && // f
    bytes[5] === 0x74 && // t
    bytes[6] === 0x79 && // y
    bytes[7] === 0x70 // p
  );
}

/**
 * Shallow check for a poster image. The browser uploads a JPEG or WebP; this
 * only rejects an object whose signed Content-Type was spoofed.
 */
export function isValidImageMagicBytes(
  bytes: Uint8Array | Buffer,
  mimeType: string,
): boolean {
  const normalized = normalizeVideoMimeType(mimeType);

  if (normalized === VIDEO_THUMBNAIL_MIME_TYPE_JPEG) {
    return (
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    );
  }

  if (normalized === VIDEO_THUMBNAIL_MIME_TYPE_WEBP) {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 && // R
      bytes[1] === 0x49 && // I
      bytes[2] === 0x46 && // F
      bytes[3] === 0x46 && // F
      bytes[8] === 0x57 && // W
      bytes[9] === 0x45 && // E
      bytes[10] === 0x42 && // B
      bytes[11] === 0x50 // P
    );
  }

  return false;
}
