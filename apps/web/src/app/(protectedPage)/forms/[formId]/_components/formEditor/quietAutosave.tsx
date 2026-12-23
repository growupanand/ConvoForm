"use client";

import { AlertCircle } from "lucide-react";
import { usePathname } from "next/navigation";
import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { cn } from "@/lib/utils";

export type QuietAutosaveStatus =
  | "idle"
  | "saved"
  | "pending"
  | "saving"
  | "error"
  | "invalid";

export type BlockingAutosaveStatus = "error" | "invalid";

const SAVED_STATUS_VISIBLE_MS = 2400;
const SAVING_STATUS_DELAY_MS = 150;

type SourceAutosaveAction = () => Promise<void> | void;

type AutosaveContextValue = {
  sources: Record<string, QuietAutosaveStatus>;
  setSourceStatus: (id: string, status: QuietAutosaveStatus | null) => void;
  setSourceRetry: (id: string, retry: SourceAutosaveAction | null) => void;
  retrySource: (id: string) => void;
  flushAllSources: () => Promise<void>;
  trackPendingFlush: (promise: Promise<void>) => void;
  getBlockingAutosaveStatus: () => BlockingAutosaveStatus | null;
  restoreLastFieldFocus: () => void;
};

const FormAutosaveContext = createContext<AutosaveContextValue | undefined>(
  undefined,
);

const noopFlushAll = async () => undefined;

export function useFormAutosaveFlush() {
  const context = useContext(FormAutosaveContext);
  return context?.flushAllSources ?? noopFlushAll;
}

export function useFormAutosaveBlockingStatus() {
  const context = useContext(FormAutosaveContext);
  return (
    context?.getBlockingAutosaveStatus ??
    (() => null as BlockingAutosaveStatus | null)
  );
}

/** True while any editor field has unsaved work (debouncing or saving). */
export function useFormAutosaveSaving() {
  const context = useContext(FormAutosaveContext);
  if (!context) {
    return false;
  }
  return Object.values(context.sources).some(
    (status) => status === "pending" || status === "saving",
  );
}

export function useFormAutosaveInvalid() {
  const context = useContext(FormAutosaveContext);
  if (!context) {
    return false;
  }
  return Object.values(context.sources).some((status) => status === "invalid");
}

export function FormAutosaveProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isFormEditorPage = /^\/forms\/[^/]+$/.test(pathname);
  const [sources, setSources] = useState<Record<string, QuietAutosaveStatus>>(
    {},
  );
  const sourcesRef = useRef<Record<string, QuietAutosaveStatus>>({});
  const retriesRef = useRef(new Map<string, SourceAutosaveAction>());
  const pendingFlushesRef = useRef(new Set<Promise<void>>());
  const lastFieldRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        lastFieldRef.current = target;
      }
    };
    document.addEventListener("focusin", handleFocusIn);
    return () => document.removeEventListener("focusin", handleFocusIn);
  }, []);

  useEffect(() => {
    if (!isFormEditorPage) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        for (const flush of retriesRef.current.values()) {
          void flush();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFormEditorPage]);

  const restoreLastFieldFocus = useCallback(() => {
    requestAnimationFrame(() => {
      const element = lastFieldRef.current;
      if (element?.isConnected) {
        element.focus();
      }
    });
  }, []);

  const setSourceStatus = useCallback(
    (id: string, status: QuietAutosaveStatus | null) => {
      const previous = sourcesRef.current;
      let next: Record<string, QuietAutosaveStatus>;

      if (status === null) {
        if (!(id in previous)) {
          return;
        }
        next = { ...previous };
        delete next[id];
      } else {
        if (previous[id] === status) {
          return;
        }
        next = { ...previous, [id]: status };
      }

      sourcesRef.current = next;
      setSources(next);
    },
    [],
  );

  const setSourceRetry = useCallback(
    (id: string, retry: SourceAutosaveAction | null) => {
      if (retry) {
        retriesRef.current.set(id, retry);
      } else {
        retriesRef.current.delete(id);
      }
    },
    [],
  );

  const retrySource = useCallback((id: string) => {
    void retriesRef.current.get(id)?.();
  }, []);

  const trackPendingFlush = useCallback((promise: Promise<void>) => {
    pendingFlushesRef.current.add(promise);
    void promise
      .finally(() => {
        pendingFlushesRef.current.delete(promise);
      })
      .catch(() => undefined);
  }, []);

  const flushAllSources = useCallback(async () => {
    const sourceFlushes = Array.from(retriesRef.current.values(), (flush) =>
      Promise.resolve(flush()),
    );
    const unmountFlushes = Array.from(pendingFlushesRef.current);
    await Promise.all([...sourceFlushes, ...unmountFlushes]);
  }, []);

  const getBlockingAutosaveStatus =
    useCallback((): BlockingAutosaveStatus | null => {
      const statuses = Object.values(sourcesRef.current);
      if (statuses.includes("error")) {
        return "error";
      }
      if (statuses.includes("invalid")) {
        return "invalid";
      }
      return null;
    }, []);

  const value = useMemo(
    () => ({
      sources,
      setSourceStatus,
      setSourceRetry,
      retrySource,
      flushAllSources,
      trackPendingFlush,
      getBlockingAutosaveStatus,
      restoreLastFieldFocus,
    }),
    [
      sources,
      setSourceStatus,
      setSourceRetry,
      retrySource,
      flushAllSources,
      trackPendingFlush,
      getBlockingAutosaveStatus,
      restoreLastFieldFocus,
    ],
  );

  return (
    <FormAutosaveContext.Provider value={value}>
      {children}
    </FormAutosaveContext.Provider>
  );
}

function useAutosaveContext() {
  const context = useContext(FormAutosaveContext);
  if (!context) {
    throw new Error(
      "useQuietAutosave must be used inside FormAutosaveProvider",
    );
  }
  return context;
}

export function FormAutosaveStatusIndicator({
  className,
}: {
  className?: string;
}) {
  const context = useContext(FormAutosaveContext);
  if (!context) {
    return null;
  }

  const entries = Object.entries(context.sources);
  const errorIds = entries
    .filter(([, status]) => status === "error")
    .map(([id]) => id);
  const invalidIds = entries
    .filter(([, status]) => status === "invalid")
    .map(([id]) => id);
  const retryIds = [...errorIds, ...invalidIds];
  if (retryIds.length === 0) {
    return null;
  }

  // Normal saving/saved states live in the Publish button now; the header only
  // surfaces autosave failures or validation blocks so the user can recover.
  const message =
    errorIds.length === 0 && invalidIds.length > 0
      ? "Can't save until fixed"
      : "Couldn't save";

  return (
    <div
      aria-live="assertive"
      className={cn(
        "flex min-h-5 items-center justify-end gap-1.5 text-xs font-medium",
        className,
      )}
    >
      <AlertCircle className="size-3.5 shrink-0 text-red-600" />
      <span className="text-red-700">{message}</span>
      <button
        type="button"
        onClick={() => {
          for (const id of retryIds) {
            context.retrySource(id);
          }
          context.restoreLastFieldFocus();
        }}
        className="ml-0.5 font-medium text-red-800 underline underline-offset-2 hover:text-red-900 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-1"
      >
        Retry
      </button>
    </div>
  );
}

type UseQuietAutosaveOptions<T> = {
  sourceId: string;
  debounceMs?: number;
  getSnapshot: () => T;
  isEqual: (a: T, b: T) => boolean;
  validate?: () => Promise<boolean> | boolean;
  save: (snapshot: T) => Promise<void>;
  onSaved?: (snapshot: T) => void;
};

export function useQuietAutosave<T>({
  sourceId,
  debounceMs = 700,
  getSnapshot,
  isEqual,
  validate,
  save,
  onSaved,
}: UseQuietAutosaveOptions<T>) {
  const { setSourceStatus, setSourceRetry, trackPendingFlush } =
    useAutosaveContext();
  const [status, setStatus] = useState<QuietAutosaveStatus>("idle");
  const statusRef = useRef<QuietAutosaveStatus>("idle");
  const handlersRef = useRef({ getSnapshot, isEqual, validate, save, onSaved });
  handlersRef.current = { getSnapshot, isEqual, validate, save, onSaved };

  const savedRef = useRef<T | null>(null);
  const savedInitializedRef = useRef(false);
  if (!savedInitializedRef.current) {
    savedRef.current = getSnapshot();
    savedInitializedRef.current = true;
  }

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savingIndicatorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const inFlightRef = useRef(false);
  const queuedRef = useRef(false);
  const mountedRef = useRef(true);
  const triggerRef = useRef<() => void>(() => undefined);
  const waitersRef = useRef<Array<() => void>>([]);

  const settleWaiters = useCallback(() => {
    const waiters = waitersRef.current;
    waitersRef.current = [];
    for (const resolve of waiters) {
      resolve();
    }
  }, []);

  const clearSavedHideTimer = useCallback(() => {
    if (savedHideTimerRef.current) {
      clearTimeout(savedHideTimerRef.current);
      savedHideTimerRef.current = null;
    }
  }, []);

  const clearSavingIndicatorTimer = useCallback(() => {
    if (savingIndicatorTimerRef.current) {
      clearTimeout(savingIndicatorTimerRef.current);
      savingIndicatorTimerRef.current = null;
    }
  }, []);

  const updateStatus = useCallback(
    (next: QuietAutosaveStatus) => {
      clearSavedHideTimer();
      statusRef.current = next;
      setStatus(next);
      setSourceStatus(sourceId, next);

      if (next === "saved") {
        savedHideTimerRef.current = setTimeout(() => {
          savedHideTimerRef.current = null;
          if (statusRef.current === "saved") {
            statusRef.current = "idle";
            setStatus("idle");
            setSourceStatus(sourceId, "idle");
          }
        }, SAVED_STATUS_VISIBLE_MS);
      }
    },
    [clearSavedHideTimer, setSourceStatus, sourceId],
  );

  const isDirty = useCallback(() => {
    const handler = handlersRef.current;
    if (savedRef.current === null) {
      return true;
    }
    return !handler.isEqual(handler.getSnapshot(), savedRef.current);
  }, []);

  const flushLatestSnapshot = useCallback(() => {
    const handler = handlersRef.current;
    const saved = savedRef.current;
    if (saved === null) {
      return;
    }
    const snapshot = handler.getSnapshot();
    if (!handler.isEqual(snapshot, saved)) {
      const savePromise = handler.save(snapshot).catch(() => undefined);
      trackPendingFlush(savePromise);
    }
  }, [trackPendingFlush]);

  const trigger = useCallback(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }

    if (inFlightRef.current) {
      queuedRef.current = true;
      return;
    }

    if (!isDirty()) {
      if (statusRef.current === "pending") {
        updateStatus("idle");
      }
      settleWaiters();
      return;
    }

    inFlightRef.current = true;
    if (statusRef.current === "error") {
      updateStatus("pending");
    }

    void (async () => {
      try {
        const valid = handlersRef.current.validate
          ? await handlersRef.current.validate()
          : true;

        if (!mountedRef.current) {
          inFlightRef.current = false;
          queuedRef.current = false;
          flushLatestSnapshot();
          settleWaiters();
          return;
        }

        if (!valid) {
          inFlightRef.current = false;
          queuedRef.current = false;
          clearSavingIndicatorTimer();
          updateStatus("invalid");
          settleWaiters();
          return;
        }

        const snapshot = handlersRef.current.getSnapshot();
        clearSavingIndicatorTimer();
        savingIndicatorTimerRef.current = setTimeout(() => {
          savingIndicatorTimerRef.current = null;
          if (inFlightRef.current && mountedRef.current) {
            updateStatus("saving");
          }
        }, SAVING_STATUS_DELAY_MS);

        await handlersRef.current.save(snapshot);
        clearSavingIndicatorTimer();
        inFlightRef.current = false;
        savedRef.current = snapshot;
        handlersRef.current.onSaved?.(snapshot);

        const hasNewer = isDirty();
        const shouldResave = queuedRef.current && hasNewer;
        queuedRef.current = false;
        if (shouldResave) {
          if (!mountedRef.current) {
            flushLatestSnapshot();
            settleWaiters();
            return;
          }
          triggerRef.current();
          return;
        }

        if (!mountedRef.current) {
          if (hasNewer) {
            flushLatestSnapshot();
          }
          settleWaiters();
          return;
        }

        updateStatus(hasNewer ? "pending" : "saved");
        settleWaiters();
      } catch {
        clearSavingIndicatorTimer();
        inFlightRef.current = false;
        queuedRef.current = false;
        if (!mountedRef.current) {
          flushLatestSnapshot();
          settleWaiters();
          return;
        }
        updateStatus("error");
        settleWaiters();
      }
    })();
  }, [
    clearSavingIndicatorTimer,
    flushLatestSnapshot,
    isDirty,
    settleWaiters,
    updateStatus,
  ]);

  useEffect(() => {
    triggerRef.current = trigger;
  }, [trigger]);

  const schedule = useCallback(
    (delay = debounceMs) => {
      if (statusRef.current !== "saving") {
        updateStatus("pending");
      }
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
      debounceRef.current = setTimeout(() => {
        debounceRef.current = null;
        triggerRef.current();
      }, delay);
    },
    [debounceMs, updateStatus],
  );

  const flush = useCallback(() => {
    triggerRef.current();
  }, []);

  const flushAndWait = useCallback(() => {
    return new Promise<void>((resolve) => {
      waitersRef.current.push(resolve);
      triggerRef.current();
    });
  }, []);

  const syncSaved = useCallback(
    (snapshot: T) => {
      savedRef.current = snapshot;
      if (statusRef.current !== "saving") {
        updateStatus("idle");
      }
    },
    [updateStatus],
  );

  useEffect(() => {
    mountedRef.current = true;
    const handleVisibilityChange = () => {
      if (
        document.visibilityState === "hidden" &&
        statusRef.current === "pending"
      ) {
        triggerRef.current();
      }
    };
    const handlePageHide = () => {
      if (statusRef.current === "pending") {
        triggerRef.current();
      }
    };
    const handleOnline = () => {
      if (statusRef.current === "error") {
        triggerRef.current();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("online", handleOnline);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("online", handleOnline);
      mountedRef.current = false;
      clearSavingIndicatorTimer();
      clearSavedHideTimer();
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
      if (!inFlightRef.current) {
        const handler = handlersRef.current;
        const saved = savedRef.current;
        if (saved !== null) {
          const snapshot = handler.getSnapshot();
          if (!handler.isEqual(snapshot, saved)) {
            const savePromise = handler.save(snapshot).catch(() => undefined);
            trackPendingFlush(savePromise);
            void savePromise.finally(settleWaiters);
            return;
          }
        }
        settleWaiters();
      }
    };
  }, [
    clearSavedHideTimer,
    clearSavingIndicatorTimer,
    settleWaiters,
    trackPendingFlush,
  ]);

  useEffect(() => {
    setSourceStatus(sourceId, statusRef.current);
    return () => {
      setSourceStatus(sourceId, null);
    };
  }, [setSourceStatus, sourceId]);

  useEffect(() => {
    setSourceRetry(sourceId, flushAndWait);
    return () => {
      setSourceRetry(sourceId, null);
    };
  }, [flushAndWait, setSourceRetry, sourceId]);

  return {
    status,
    schedule,
    flush,
    retry: flush,
    syncSaved,
  };
}
