import posthog from "posthog-js";

export type FormShareMethod = "copy" | "bulk_download";

/**
 * Sends the one `form:share` event used by every sharing entry point, so the
 * funnel stays consistent. Analytics failures never affect the share itself.
 */
export function trackFormShare(
  method: FormShareMethod,
  formId: string,
  properties: Record<string, unknown> = {},
) {
  try {
    posthog.capture("form:share", { method, formId, ...properties });
  } catch {
    // Analytics must never turn a successful share into a failure.
  }
}
