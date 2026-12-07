export const MAX_TRACKING_PARAMS = 50;

export const MAX_TRACKING_PARAM_VALUE_LENGTH = 200;

/**
 * Keeps only the URL parameters the form owner declared, trims them, drops
 * empty values and caps the stored value length.
 *
 * The form declaration is authoritative: values for undeclared keys are
 * dropped even when a client sends them. Values are opaque strings; they are
 * attribution hints, never trusted identity.
 */
export function sanitizeTrackingParams(
  declared: readonly string[] | null | undefined,
  incoming: Record<string, unknown> | null | undefined,
): Record<string, string> {
  if (!declared?.length || !incoming) {
    return {};
  }

  const declaredNames = new Set(declared);
  const result: Record<string, string> = {};

  for (const [name, rawValue] of Object.entries(incoming)) {
    if (Object.keys(result).length >= MAX_TRACKING_PARAMS) {
      break;
    }

    if (!declaredNames.has(name) || typeof rawValue !== "string") {
      continue;
    }

    const value = rawValue.trim().slice(0, MAX_TRACKING_PARAM_VALUE_LENGTH);

    if (value) {
      result[name] = value;
    }
  }

  return result;
}
