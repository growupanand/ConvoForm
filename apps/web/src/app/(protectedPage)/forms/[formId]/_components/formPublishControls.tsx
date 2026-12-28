"use client";

import Spinner from "@/components/common/spinner";
import { api } from "@/trpc/react";
import {
  Badge,
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  toast,
} from "@convoform/ui";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Check, History, Loader2, Upload } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";

import { usePermission } from "@/contexts/OrganizationRoleContext";
import { EASE } from "@/lib/motion";
import { cn } from "@/lib/utils";
import {
  useFormAutosaveBlockingStatus,
  useFormAutosaveFlush,
  useFormAutosaveInvalid,
  useFormAutosaveSaving,
} from "./formEditor/quietAutosave";

type Props = {
  formId: string;
  appearance?: "default" | "quiet" | "grouped";
};

type PublishButtonState =
  | "saving"
  | "invalid"
  | "unpublished"
  | "publishing"
  | "published";

// Longest label; keeps the button width stable across every state.
const PUBLISH_BUTTON_SIZER = "Draft needs fixing";

function getPublishButtonLabel(state: PublishButtonState) {
  switch (state) {
    case "saving":
      return "Saving changes…";
    case "invalid":
      return "Draft needs fixing";
    case "unpublished":
      return "Publish changes";
    case "publishing":
      return "Publishing…";
    case "published":
      return "Published";
  }
}

export function FormPublishControls({
  formId,
  appearance = "default",
}: Readonly<Props>) {
  const queryClient = useQueryClient();
  const canPublish = usePermission({ form: ["publish"] });
  const flushAutosave = useFormAutosaveFlush();
  const getBlockingAutosaveStatus = useFormAutosaveBlockingStatus();
  const isAutoSaving = useFormAutosaveSaving();
  const hasInvalidAutosave = useFormAutosaveInvalid();
  const shouldReduceMotion = useReducedMotion();
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isPreparingPublish, setIsPreparingPublish] = useState(false);

  const {
    data: publishState,
    isLoading: isLoadingPublishState,
    isFetching: isFetchingPublishState,
  } = api.form.getPublishState.useQuery({ formId });

  const { data: versions, isLoading: isLoadingVersions } =
    api.form.getVersions.useQuery(
      { formId },
      {
        enabled: isHistoryOpen,
      },
    );

  const publishForm = api.form.publish.useMutation({
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: [["form"]],
      });
    },
  });

  const hasUnpublishedChanges = publishState?.hasUnpublishedChanges === true;
  const isPublishing = publishForm.isPending || isPreparingPublish;
  // After an autosave finishes, keep "Saving changes…" up while the publish
  // state refetch catches up so the button never flashes "Published".
  const isResolvingPublishState =
    isFetchingPublishState &&
    publishState !== undefined &&
    !hasUnpublishedChanges;

  const publishButtonState: PublishButtonState = isPublishing
    ? "publishing"
    : hasInvalidAutosave
      ? "invalid"
      : isAutoSaving || isResolvingPublishState
        ? "saving"
        : hasUnpublishedChanges
          ? "unpublished"
          : "published";
  const publishButtonLabel = getPublishButtonLabel(publishButtonState);
  const isPublishBusy =
    publishButtonState === "saving" || publishButtonState === "publishing";
  const isPublishDisabled =
    isLoadingPublishState || publishButtonState !== "unpublished";
  const publishIconKey = isPublishBusy ? "busy" : publishButtonState;

  const handlePublish = () => {
    const publishPromise = (async () => {
      setIsPreparingPublish(true);
      try {
        await flushAutosave();
        const blockingStatus = getBlockingAutosaveStatus();
        if (blockingStatus === "invalid") {
          throw new Error(
            "Can't publish until the highlighted fields are fixed.",
          );
        }
        if (blockingStatus === "error") {
          throw new Error(
            "Some changes couldn't be saved. Retry before publishing.",
          );
        }
        return await publishForm.mutateAsync({ formId });
      } finally {
        setIsPreparingPublish(false);
      }
    })();

    toast.promise(publishPromise, {
      loading: "Publishing changes...",
      success: "Published successfully",
      error: (error) =>
        error instanceof Error ? error.message : "Unable to publish changes",
    });
  };

  const isDefaultAppearance = appearance === "default";
  const isGroupedAppearance = appearance === "grouped";

  const historyPopover = (
    <Popover open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant={isDefaultAppearance ? "outline" : "ghost"}
          className="px-2"
          aria-label="Version history"
          title="Version history"
        >
          <History className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <div className="space-y-1">
          <p className="text-sm font-semibold">Version history</p>
          <p className="text-xs text-muted-foreground">
            Every publish is a read-only snapshot of the form.
          </p>
        </div>

        <div className="mt-3 max-h-72 overflow-y-auto">
          {isLoadingVersions ? (
            <Spinner label="Loading versions..." />
          ) : !versions || versions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              This form has no published versions yet.
            </p>
          ) : (
            <ul className="space-y-3">
              {versions.map((version) => (
                <li
                  key={version.id}
                  className="flex items-start justify-between gap-3 border-b pb-3 last:border-b-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      v{version.versionNumber}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {formatPublishedAt(version.publishedAt)} by{" "}
                      {version.publishedBy.name}
                    </p>
                  </div>
                  {version.versionNumber === versions[0]?.versionNumber && (
                    <Badge variant="customSuccess">Latest</Badge>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );

  const publishButton = canPublish ? (
    <Button
      type="button"
      size="sm"
      onClick={handlePublish}
      disabled={isPublishDisabled}
      aria-busy={isPublishBusy}
      title={
        publishButtonState === "unpublished"
          ? "Publish the current draft"
          : publishButtonState === "invalid"
            ? "Fix the highlighted fields before publishing"
            : publishButtonState === "published"
              ? "No changes to publish"
              : undefined
      }
      className={cn(
        "gap-1.5 px-2.5 transition-[background-color,color,opacity] duration-200",
        publishButtonState !== "published" && "disabled:opacity-100",
      )}
    >
      <span
        aria-hidden="true"
        className="relative grid size-4 shrink-0 place-items-center"
      >
        <AnimatePresence initial={false}>
          <motion.span
            key={publishIconKey}
            initial={
              shouldReduceMotion
                ? false
                : {
                    opacity: 0,
                    scale: 0.6,
                    rotate: publishButtonState === "published" ? -22 : 14,
                  }
            }
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            exit={shouldReduceMotion ? undefined : { opacity: 0, scale: 0.6 }}
            transition={
              shouldReduceMotion
                ? { duration: 0 }
                : { duration: 0.22, ease: EASE.smoothOut }
            }
            className="col-start-1 row-start-1 flex items-center justify-center"
          >
            {isPublishBusy ? (
              <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
            ) : publishButtonState === "invalid" ? (
              <AlertCircle className="size-4" />
            ) : publishButtonState === "unpublished" ? (
              <Upload className="size-4" />
            ) : (
              <Check className="size-4" strokeWidth={2.4} />
            )}
          </motion.span>
        </AnimatePresence>
      </span>

      <span className="sr-only">{publishButtonLabel}</span>
      <span
        aria-hidden="true"
        className="relative grid h-5 place-items-center overflow-hidden"
      >
        <span className="invisible col-start-1 row-start-1 whitespace-nowrap">
          {PUBLISH_BUTTON_SIZER}
        </span>
        <AnimatePresence initial={false}>
          <motion.span
            key={publishButtonState}
            initial={
              shouldReduceMotion
                ? false
                : { y: 9, opacity: 0, filter: "blur(2px)" }
            }
            animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
            exit={
              shouldReduceMotion
                ? undefined
                : { y: -9, opacity: 0, filter: "blur(2px)" }
            }
            transition={
              shouldReduceMotion
                ? { duration: 0 }
                : { duration: 0.22, ease: EASE.smoothOut }
            }
            className="col-start-1 row-start-1 flex items-center justify-center whitespace-nowrap"
          >
            {publishButtonLabel}
          </motion.span>
        </AnimatePresence>
      </span>
    </Button>
  ) : null;

  return (
    <div className="flex items-center gap-2">
      {isGroupedAppearance ? (
        <div className="inline-flex items-center rounded-lg border border-border bg-background p-0.5">
          {historyPopover}
          {publishButton}
        </div>
      ) : (
        <>
          {historyPopover}
          {publishButton}
        </>
      )}
    </div>
  );
}

function formatPublishedAt(value: Date | string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}
