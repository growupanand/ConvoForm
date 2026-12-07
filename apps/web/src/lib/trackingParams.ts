import { sanitizeTrackingParams } from "@convoform/db/src/schema";

/**
 * Reads the URL parameters declared as hidden fields on the form. Undeclared
 * parameters are ignored, and the same sanitizing rules as the server are
 * applied so the request body only carries values that can be stored.
 */
export function readTrackingParamsFromLocation(
  declaredHiddenFields: readonly string[] | null | undefined,
): Record<string, string> {
  if (typeof window === "undefined" || !declaredHiddenFields?.length) {
    return {};
  }

  const searchParams = new URLSearchParams(window.location.search);
  const captured: Record<string, string> = {};

  for (const name of declaredHiddenFields) {
    const value = searchParams.get(name);
    if (value !== null) {
      captured[name] = value;
    }
  }

  return sanitizeTrackingParams(declaredHiddenFields, captured);
}
