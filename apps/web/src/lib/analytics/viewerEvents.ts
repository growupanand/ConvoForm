import posthog, { type CaptureResult } from "posthog-js";

export type ViewerEventName =
  | "landingScreen:view"
  | "landingScreen:start"
  | "endScreen:view"
  | "fileUpload:failed";

const VIEWER_EVENT_NAMES: ReadonlySet<string> = new Set<ViewerEventName>([
  "landingScreen:view",
  "landingScreen:start",
  "endScreen:view",
  "fileUpload:failed",
]);

export type ViewerEventContext = {
  formId: string;
  formVersionId: string | null;
  organizationId: string;
  /** Null until the respondent starts the conversation. */
  conversationId: string | null;
  hiddenFieldNames: string[];
  isUserEmployee: boolean;
};

export type ViewerEventProperties = Record<
  string,
  string | number | boolean | null | undefined
>;

/**
 * Sends an event only the browser can see. Everything else in the form viewer
 * is tracked on the server, so it survives a closed tab or an ad blocker.
 */
export function captureViewerEvent(
  eventName: ViewerEventName,
  context: ViewerEventContext,
  properties: ViewerEventProperties = {},
) {
  try {
    posthog.capture(eventName, {
      ...properties,
      ...context,
      channel: "web",
      isOwnerPreview: false,
      // Same person as the server events. Before the conversation starts there
      // is no id yet, so PostHog's anonymous browser id is kept.
      ...(context.conversationId
        ? { distinct_id: context.conversationId }
        : {}),
      $groups: { organization: context.organizationId },
    });
  } catch {
    // Analytics must never affect the form.
  }
}

/**
 * posthog-js adds page URLs and campaign parameters to every event. On a form
 * link those hold hidden field values, so remove them from viewer events.
 */
export function removeHiddenFieldValues(
  event: CaptureResult | null,
): CaptureResult | null {
  if (!event || !VIEWER_EVENT_NAMES.has(event.event)) {
    return event;
  }

  const names: unknown = event.properties.hiddenFieldNames;
  const hiddenFieldNames = new Set(Array.isArray(names) ? names : []);

  const clean = <T extends Record<string, unknown>>(properties: T): T =>
    Object.fromEntries(
      Object.entries(properties)
        .filter(
          ([key]) =>
            !hiddenFieldNames.has(
              key.replace(/^\$(session_entry_|initial_)/, ""),
            ),
        )
        .map(([key, value]) => [
          key,
          typeof value === "string" && /^https?:\/\//.test(value)
            ? value.replace(/[?#].*$/, "")
            : value,
        ]),
    ) as T;

  return {
    ...event,
    properties: clean(event.properties),
    ...(event.$set ? { $set: clean(event.$set) } : {}),
    ...(event.$set_once ? { $set_once: clean(event.$set_once) } : {}),
  };
}
