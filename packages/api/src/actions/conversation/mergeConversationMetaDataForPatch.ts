import type { RespondentMetadata } from "@convoform/db/src/schema";

/**
 * Client patches replace metaData wholesale and never include server-written
 * insights or labels. Preserve them when the incoming payload omits them.
 */
export function mergeConversationMetaDataForPatch(
  incoming: RespondentMetadata,
  existing: RespondentMetadata | null | undefined,
  options: { usedDefaultModel?: boolean } = {},
): RespondentMetadata {
  // Only the server may set this one, so the client's value is ignored.
  const { usedDefaultModel: _usedDefaultModel, ...rest } = incoming;
  const merged: RespondentMetadata = rest;

  if (options.usedDefaultModel || existing?.usedDefaultModel) {
    merged.usedDefaultModel = true;
  }

  if (incoming.insights === undefined && existing?.insights !== undefined) {
    merged.insights = existing.insights;
  }

  if (incoming.labels === undefined && existing?.labels !== undefined) {
    merged.labels = existing.labels;
  }

  if (
    incoming.trackingParams === undefined &&
    existing?.trackingParams !== undefined
  ) {
    merged.trackingParams = existing.trackingParams;
  }

  if (
    incoming.isOwnerPreview === undefined &&
    existing?.isOwnerPreview !== undefined
  ) {
    merged.isOwnerPreview = existing.isOwnerPreview;
  }

  if (
    incoming.isUserEmployee === undefined &&
    existing?.isUserEmployee !== undefined
  ) {
    merged.isUserEmployee = existing.isUserEmployee;
  }

  return merged;
}
