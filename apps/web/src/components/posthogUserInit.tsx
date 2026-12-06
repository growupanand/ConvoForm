"use client";

import { usePostHog } from "posthog-js/react";
import { useEffect, useRef } from "react";

import { authClient } from "@/lib/auth-client";

export function PosthogUserInit() {
  const { data: session, isPending } = authClient.useSession();
  const posthog = usePostHog();
  const previousUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (isPending) {
      return;
    }

    const userId = session?.user.id ?? null;
    const previousUserId = previousUserIdRef.current;

    if (userId === null) {
      if (previousUserId !== null) {
        posthog.reset();
      }
      previousUserIdRef.current = null;
      return;
    }

    if (previousUserId !== null && previousUserId !== userId) {
      posthog.reset();
    }

    if (!session) {
      return;
    }

    const userDetails: Record<string, string> = {};
    if (session.user.email) {
      userDetails.email = session.user.email;
    }
    if (session.user.name) {
      userDetails.name = session.user.name;
    }
    if (session.user.image) {
      userDetails.imageUrl = session.user.image;
    }

    posthog.identify(userId, userDetails);
    previousUserIdRef.current = userId;
  }, [session, isPending, posthog]);

  return null;
}
