import type { Conversation } from "@convoform/db/src/schema";

export type TranscriptFileKind = "video" | "photo" | "document";

/**
 * Maps a transcript file id to the snapshotted field type. Without this the
 * transcript probes `video.getMetadata` first, which errors for every document
 * or photo and surfaces a "Video not found" toast even though the file loaded
 * fine.
 */
export function buildTranscriptFileKinds(
  formFieldResponses: Conversation["formFieldResponses"],
): Record<string, TranscriptFileKind> {
  const kinds: Record<string, TranscriptFileKind> = {};

  for (const field of formFieldResponses) {
    if (!field.fieldValue) {
      continue;
    }

    const inputType = field.fieldConfiguration.inputType;

    if (inputType === "video") {
      kinds[field.fieldValue] = "video";
    } else if (inputType === "photo") {
      kinds[field.fieldValue] = "photo";
    } else if (inputType === "fileUpload") {
      kinds[field.fieldValue] = "document";
    }
  }

  return kinds;
}
