"use client";

import { copyFormShareLink } from "@/lib/analytics/copyFormShareLink";
import { toast } from "@convoform/ui";
import { useCallback } from "react";

/**
 * Copies a share link, tracks the share and shows the same recovery message
 * everywhere links are copied.
 */
export function useCopyFormShareLink(formId: string) {
  return useCallback(
    async (link: string) => {
      const copied = await copyFormShareLink(link, formId);
      if (!copied) {
        toast.error("Could not copy the link. Select it and copy manually.");
      }
      return copied;
    },
    [formId],
  );
}
