/**
 * What the visitor has tried on this page, for the summary at its end. It
 * lives in memory only and is never sent anywhere.
 */
const tried = new Set<string>();
const listeners = new Set<() => void>();
const none: readonly string[] = [];
let snapshot: readonly string[] = [];

export function logTried(name: string) {
  if (tried.has(name)) return;
  tried.add(name);
  snapshot = [...tried];
  for (const listener of listeners) listener();
}

export const visitLog = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  read: () => snapshot,
  readOnServer: () => none,
};

export function resetVisitLog() {
  tried.clear();
  snapshot = none;
}
