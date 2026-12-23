"use client";

import Spinner from "@/components/common/spinner";
import { api } from "@/trpc/react";
import {
  getLanguageName,
  getTranslationStatus,
} from "@convoform/db/src/schema";
import {
  Badge,
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  toast,
} from "@convoform/ui";
import { useQueryClient } from "@tanstack/react-query";
import { History, Languages, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import { useFormAutosaveFlush } from "./formEditor/quietAutosave";

type Props = {
  formId: string;
  appearance?: "default" | "quiet" | "grouped";
};

export function FormPublishControls({
  formId,
  appearance = "default",
}: Readonly<Props>) {
  const queryClient = useQueryClient();
  const flushAutosave = useFormAutosaveFlush();
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isPreparingPublish, setIsPreparingPublish] = useState(false);

  const { data: publishState, isLoading: isLoadingPublishState } =
    api.form.getPublishState.useQuery({ formId });

  const { data: draftForm } = api.form.getDraftWithFields.useQuery({
    id: formId,
  });

  const { data: versions, isLoading: isLoadingVersions } =
    api.form.getVersions.useQuery(
      { formId },
      {
        enabled: isHistoryOpen,
      },
    );

  const translationWarning = useMemo(() => {
    if (!draftForm) return null;

    const warnings = (draftForm.enabledLanguages ?? []).flatMap((language) => {
      const status = getTranslationStatus(
        draftForm,
        draftForm.formFields,
        language,
      );
      const count = status.counts.missing + status.counts.outdated;
      if (count === 0) return [];
      return [
        `${count} ${getLanguageName(language)} ${
          count === 1 ? "translation needs" : "translations need"
        } attention`,
      ];
    });

    return warnings.length > 0 ? warnings.join(", ") : null;
  }, [draftForm]);

  const publishForm = api.form.publish.useMutation({
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: [["form"]],
      });
    },
  });

  const hasUnpublishedChanges = publishState?.hasUnpublishedChanges === true;
  const isPublishing = publishForm.isPending || isPreparingPublish;

  const handlePublish = () => {
    const publishPromise = (async () => {
      setIsPreparingPublish(true);
      try {
        await flushAutosave();
        return await publishForm.mutateAsync({ formId });
      } finally {
        setIsPreparingPublish(false);
      }
    })();

    toast.promise(publishPromise, {
      loading: "Publishing changes...",
      success: "Published successfully",
      error: "Unable to publish changes",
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

  const publishButton = (
    <Button
      type="button"
      size="sm"
      onClick={handlePublish}
      disabled={isLoadingPublishState || isPublishing || !hasUnpublishedChanges}
      title={
        hasUnpublishedChanges
          ? "Publish the current draft"
          : "No changes to publish"
      }
    >
      {isPublishing ? (
        <Spinner className="size-4" />
      ) : (
        <Upload className="me-2 size-4" />
      )}
      Publish
    </Button>
  );

  return (
    <div className="flex items-center gap-2">
      {hasUnpublishedChanges &&
        (isDefaultAppearance ? (
          <Badge
            variant="customWarning"
            data-testid="unpublished-changes-badge"
          >
            Unpublished changes
          </Badge>
        ) : (
          <span
            className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-amber-700"
            data-testid="unpublished-changes-badge"
          >
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-amber-500"
            />
            Unpublished changes
          </span>
        ))}

      {translationWarning && (
        <span
          className="hidden items-center gap-1 text-xs text-muted-foreground lg:flex"
          title={translationWarning}
          data-testid="translation-warning"
        >
          <Languages className="size-3.5" />
          {translationWarning}
        </span>
      )}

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
