"use client";

import { api } from "@/trpc/react";
import { sendMessage } from "@convoform/websocket-client";
import { useEffect } from "react";

type RealtimeRoom =
  | { type: "form"; formId: string }
  | { type: "conversation"; conversationId: string }
  | { type: "demo" };

/**
 * Joins a realtime room with a token that proves access to it. Live updates are
 * an extra: when the token can't be loaded, the page works without them.
 */
export function useRealtimeRoom(room: RealtimeRoom) {
  const { realtime } = api.useUtils();
  const id =
    room.type === "form"
      ? room.formId
      : room.type === "conversation"
        ? room.conversationId
        : null;

  useEffect(() => {
    let isActive = true;

    const loadToken = () => {
      if (room.type === "form" && id) {
        return realtime.formToken.fetch({ formId: id });
      }
      if (room.type === "conversation" && id) {
        return realtime.conversationToken.fetch({ conversationId: id });
      }
      return realtime.demoToken.fetch();
    };

    loadToken()
      .then((token) => {
        if (isActive) sendMessage("join-room", { token });
      })
      .catch(() => undefined);

    return () => {
      isActive = false;
    };
  }, [room.type, id, realtime]);
}
