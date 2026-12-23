"use client";

import { AlertCircle, Check, Loader2 } from "lucide-react";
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
  | "error";

const SAVED_STATUS_VISIBLE_MS = 2400;
const SAVING_STATUS_DELAY_MS = 150;

type SourceAutosaveAction = () => Promise<void> | void;

type AutosaveContextValue = {
  sources: Record<string, QuietAutosaveStatus>;
  setSourceStatus: (id: string, status: QuietAutosaveStatus | null) => void;
  setSourceRetry: (id: string, retry: SourceAutosaveAction | null) => void;
  retrySource: (id: string) => void;
  flushAllSources: () => Promise<void>;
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

export function FormAutosaveProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isFormEditorPage = /^\/forms\/[^/]+$/.test(pathname);
  const [sources, setSources] = useState<Record<string, QuietAutosaveStatus>>(
    {},
  );
  const retriesRef = useRef(new Map<string, SourceAutosaveAction>());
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
      setSources((previous) => {
        if (status === null) {
          if (!(id in previous)) {
            return previous;
          }
          const next = { ...previous };
          delete next[id];
          return next;
        }
        if (previous[id] === status) {
          return previous;
        }
        return { ...previous, [id]: status };
      });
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

  const flushAllSources = useCallback(async () => {
    await Promise.all(
      Array.from(retriesRef.current.values(), (flush) =>
        Promise.resolve(flush()),
      ),
    );
  }, []);

  const value = useMemo(
    () => ({
      sources,
      setSourceStatus,
      setSourceRetry,
      retrySource,
      flushAllSources,
      restoreLastFieldFocus,
    }),
    [
      sources,
      setSourceStatus,
      setSourceRetry,
      retrySource,
      flushAllSources,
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
  const [displayStatus, setDisplayStatus] =
    useState<QuietAutosaveStatus>("idle");

  const entries = context ? Object.entries(context.sources) : [];
  const activeEntries = entries.filter(([, value]) => value !== "idle");
  const status: QuietAutosaveStatus =
    activeEntries.length === 0
      ? "idle"
      : activeEntries.some(([, value]) => value === "error")
        ? "error"
        : activeEntries.some(([, value]) => value === "saving")
          ? "saving"
          : activeEntries.some(([, value]) => value === "pending")
            ? "pending"
            : "saved";

  useEffect(() => {
    if (status !== "idle") {
      setDisplayStatus(status);
    }
  }, [status]);

  if (!context || entries.length === 0) {
    return null;
  }

  const hidden = status === "idle";
  const shownStatus = hidden ? displayStatus : status;
  const errorIds = activeEntries
    .filter(([, value]) => value === "error")
    .map(([id]) => id);

  return (
    <div
      aria-hidden={hidden}
      aria-live="polite"
      className={cn(
        "flex min-h-5 min-w-[132px] items-center justify-end gap-1.5 text-xs font-medium motion-safe:transition-opacity motion-safe:duration-200",
        hidden ? "pointer-events-none opacity-0" : "opacity-100",
        className,
      )}
    >
      {shownStatus === "saved" ? (
        <>
          <Check className="size-3.5 shrink-0 text-emerald-600" />
          <span className="text-muted-foreground">Saved</span>
        </>
      ) : null}
      {shownStatus === "pending" ? (
        <>
          <span
            aria-hidden="true"
            className="size-1.5 shrink-0 rounded-full bg-blue-600"
          />
          <span className="text-muted-foreground">Unsaved changes</span>
        </>
      ) : null}
      {shownStatus === "saving" ? (
        <>
          <Loader2 className="size-3.5 shrink-0 animate-spin text-blue-600" />
          <span className="text-muted-foreground">Saving…</span>
        </>
      ) : null}
      {shownStatus === "error" ? (
        <>
          <AlertCircle className="size-3.5 shrink-0 text-red-600" />
          <span className="text-red-700">Couldn&apos;t save</span>
          <button
            type="button"
            onClick={() => {
              for (const id of errorIds) {
                context.retrySource(id);
              }
              context.restoreLastFieldFocus();
            }}
            className="ml-0.5 font-medium text-red-800 underline underline-offset-2 hover:text-red-900 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-1"
          >
            Retry
          </button>
        </>
      ) : null}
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
  const { setSourceStatus, setSourceRetry } = useAutosaveContext();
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

      if (next === "saved") {
        savedHideTimerRef.current = setTimeout(() => {
          savedHideTimerRef.current = null;
          if (statusRef.current === "saved") {
            statusRef.current = "idle";
            setStatus("idle");
          }
        }, SAVED_STATUS_VISIBLE_MS);
      }
    },
    [clearSavedHideTimer],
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
      void handler.save(snapshot).catch(() => undefined);
    }
  }, []);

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
          updateStatus("pending");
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
            void handler
              .save(snapshot)
              .catch(() => undefined)
              .finally(settleWaiters);
            return;
          }
        }
        settleWaiters();
      }
    };
  }, [clearSavedHideTimer, clearSavingIndicatorTimer, settleWaiters]);

  useEffect(() => {
    setSourceStatus(sourceId, status);
  }, [setSourceStatus, sourceId, status]);

  useEffect(() => {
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
