"use client";

import { authClient } from "@/lib/auth-client";
import { usePostHog } from "posthog-js/react";
import { useEffect, useRef } from "react";

export function OrganizationViewAnalytics() {
  const { data: session } = authClient.useSession();
  const posthog = usePostHog();
  const hasCapturedRef = useRef(false);

  useEffect(() => {
    if (!session?.user.id || hasCapturedRef.current) {
      return;
    }
    hasCapturedRef.current = true;
    posthog.capture("organization:view");
  }, [session?.user.id, posthog]);

  return null;
}
