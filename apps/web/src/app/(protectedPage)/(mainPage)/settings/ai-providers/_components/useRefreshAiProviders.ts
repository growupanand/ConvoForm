import { api } from "@/trpc/react";

/** Reloads the saved keys, and the usage card whose limits depend on them. */
export function useRefreshAiProviders() {
  const utils = api.useUtils();
  return () =>
    Promise.all([
      utils.aiProvider.list.invalidate(),
      utils.usage.getUsgae.invalidate(),
    ]);
}
