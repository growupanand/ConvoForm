import { MediaStorageError } from "@/components/formViewer/DynamicAnswerInput/mediaUpload";
import { TRPCClientError } from "@trpc/client";

/**
 * Category of an upload failure that the server cannot record: the direct
 * upload to storage failed, the request never reached the API (offline, or
 * rejected by the host for its size), or its input was invalid. Returns null
 * for cancelled uploads and for errors the server already tracked.
 */
export function getBrowserUploadErrorType(error: unknown): string | null {
  if (error instanceof MediaStorageError) {
    return error.code.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
  }

  if (error instanceof TRPCClientError) {
    if (!error.data) return "request_failed";
    if (error.data.zodError) return "invalid_input";
  }

  return null;
}
