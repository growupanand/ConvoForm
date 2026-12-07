import posthog from "posthog-js";

import { copyLinkToClipboard } from "@/lib/url";

function formIdFromSubmissionLink(link: string) {
  return link.match(/\/view\/([^/?#]+)/)?.[1];
}

export async function copyFormShareLink(
  link: string,
  formId?: string,
): Promise<boolean> {
  const copied = await copyLinkToClipboard(link);
  if (!copied) {
    return false;
  }

  const resolvedFormId = formId ?? formIdFromSubmissionLink(link);
  if (!resolvedFormId) {
    return true;
  }

  try {
    posthog.capture("form:share", {
      method: "copy",
      formId: resolvedFormId,
    });
  } catch {
    // Analytics must never turn a successful copy into a failure.
  }

  return true;
}
