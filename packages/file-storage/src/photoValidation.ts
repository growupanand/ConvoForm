import {
  PHOTO_MIME_TYPE_HEIC,
  PHOTO_MIME_TYPE_HEIF,
  PHOTO_MIME_TYPE_JPEG,
  normalizePhotoMimeType,
} from "@convoform/db/src/schema/formFields/photo";

/**
 * ISO base media file format brands used by HEIC/HEIF images. We accept the
 * common still-image brands as the major brand or as a compatible brand.
 */
const HEIF_BRANDS = new Set([
  "heic",
  "heix",
  "hevc",
  "hevx",
  "heim",
  "heis",
  "hevm",
  "hevs",
  "heif",
  "mif1",
  "msf1",
]);

function readBrand(bytes: Uint8Array | Buffer, offset: number) {
  if (bytes.length < offset + 4) {
    return "";
  }

  return String.fromCharCode(
    bytes[offset] ?? 0,
    bytes[offset + 1] ?? 0,
    bytes[offset + 2] ?? 0,
    bytes[offset + 3] ?? 0,
  );
}

/**
 * Tiny magic-byte check used by `photo.completeUpload`.
 *
 * - JPEG starts with `FF D8 FF`.
 * - HEIC/HEIF is an ISO base media container with an `ftyp` box and a HEIF
 *   brand such as `heic`, `heix` or `mif1`.
 *
 * This is deliberately shallow. We only need to reject an object whose
 * Content-Type was spoofed; it is not a full image parser.
 */
export function isValidPhotoMagicBytes(
  bytes: Uint8Array | Buffer,
  mimeType: string,
): boolean {
  const normalized = normalizePhotoMimeType(mimeType);

  if (normalized === PHOTO_MIME_TYPE_JPEG) {
    return (
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    );
  }

  if (
    normalized === PHOTO_MIME_TYPE_HEIC ||
    normalized === PHOTO_MIME_TYPE_HEIF
  ) {
    if (bytes.length < 12 || readBrand(bytes, 4) !== "ftyp") {
      return false;
    }

    if (HEIF_BRANDS.has(readBrand(bytes, 8))) {
      return true;
    }

    // Compatible brands follow the 4-byte minor version at offset 12.
    for (let offset = 16; offset + 4 <= bytes.length; offset += 4) {
      if (HEIF_BRANDS.has(readBrand(bytes, offset))) {
        return true;
      }
    }

    return false;
  }

  return false;
}
