import { BETA_LIMITS } from "@convoform/file-storage/constants";
import { TRPCError } from "@trpc/server";

/** Base64 uses four characters for every three bytes. */
export const MAX_DOCUMENT_BASE64_LENGTH =
  Math.ceil(BETA_LIMITS.MAX_FILE_SIZE / 3) * 4;

/**
 * Decodes an uploaded document and checks the real bytes. The size and type a
 * browser declares are only a claim.
 */
export function decodeUploadedDocument(input: {
  fileBuffer: string;
  fileSize: number;
  fileType: string;
}): Buffer {
  const buffer = Buffer.from(input.fileBuffer, "base64");

  if (
    buffer.length !== input.fileSize ||
    buffer.length > BETA_LIMITS.MAX_FILE_SIZE
  ) {
    throw invalidDocument(
      "The file could not be read. Please choose it again.",
      "size_mismatch",
    );
  }

  if (!hasExpectedSignature(buffer, input.fileType)) {
    throw invalidDocument(
      "This file is not a valid PDF or JPEG.",
      "invalid_file_content",
    );
  }

  return buffer;
}

function hasExpectedSignature(buffer: Buffer, fileType: string) {
  if (fileType === "application/pdf") {
    // Some valid PDFs have a few bytes before the header.
    return buffer.subarray(0, 1024).includes("%PDF-");
  }

  return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
}

/** `errorType` is the category that upload failures are reported under. */
function invalidDocument(message: string, errorType: string) {
  return new TRPCError({
    code: "BAD_REQUEST",
    message,
    cause: new Error(message, { cause: { errorType } }),
  });
}
