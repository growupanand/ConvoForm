import { trackFormShare } from "@/lib/analytics/trackFormShare";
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
  if (resolvedFormId) {
    trackFormShare("copy", resolvedFormId);
  }

  return true;
}
