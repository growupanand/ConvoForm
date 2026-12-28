"use client";

import { usePermission } from "@/contexts/OrganizationRoleContext";
import { cn } from "@/lib/utils";
import { api } from "@/trpc/react";
import { formatFileSize } from "@convoform/common";
import {
  getPhotoAnswerPath,
  isHeicOrHeifMimeType,
} from "@convoform/db/src/schema";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Skeleton,
  toast,
} from "@convoform/ui";
import {
  Download,
  File,
  FileImage,
  FileText,
  Image as ImageIcon,
  ImageOff,
  Play,
  Trash2,
  Video,
} from "lucide-react";
import { useEffect, useState } from "react";
import Spinner from "./common/spinner";

type FileDisplayKind = "video" | "photo" | "document";
type FileDisplayAppearance = "compact" | "thumbnail" | "chat";

interface FileDisplayProps {
  fileId: string;
  className?: string;
  /**
   * Optional hint from the caller (response table knows the snapshotted input
   * type). Transcripts omit it and the component detects a video itself.
   */
  kind?: FileDisplayKind;
  /**
   * `thumbnail` shows a lazy poster image in the value column. The video is
   * still fetched only when the popover player opens.
   */
  display?: FileDisplayAppearance;
  /** Lets a sibling control (for example the field label) open the player. */
  triggerId?: string;
}

export function FileDisplay({
  fileId,
  className,
  kind,
  display = "compact",
  triggerId,
}: FileDisplayProps) {
  const [isDownloading, setIsDownloading] = useState(false);
  const [isDeletedLocally, setIsDeletedLocally] = useState(false);

  const isPhoto = kind === "photo";
  const shouldCheckVideo = kind !== "document" && !isPhoto;
  const photoMetadataQuery = api.photo.getMetadata.useQuery(
    { fileId },
    {
      enabled: Boolean(fileId) && isPhoto,
      retry: false,
      staleTime: 30_000,
      meta: { suppressErrorToast: true },
    },
  );
  const videoMetadataQuery = api.video.getMetadata.useQuery(
    { fileId },
    {
      enabled: Boolean(fileId) && shouldCheckVideo,
      retry: false,
      staleTime: 30_000,
      meta: { suppressErrorToast: true },
    },
  );

  const videoMetadata = videoMetadataQuery.data;
  const photoMetadata = photoMetadataQuery.data;

  const documentMetadataQuery = api.fileUpload.getFileMetadata.useQuery(
    { fileId },
    {
      enabled:
        Boolean(fileId) &&
        (kind === "document" ||
          (shouldCheckVideo && videoMetadataQuery.isError)),
      retry: false,
      meta: { suppressErrorToast: true },
    },
  );

  const downloadMutation = api.fileUpload.getDownloadUrl.useMutation({
    onSuccess: (data) => {
      const link = document.createElement("a");
      link.href = data.downloadUrl;
      link.download = documentMetadataQuery.data?.originalName || "download";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success("File download started");
    },
    onError: (error) => {
      console.error("Download failed:", error);
      toast.error("Failed to download file");
    },
    onSettled: () => {
      setIsDownloading(false);
    },
  });

  const handleDownload = () => {
    if (!fileId) return;
    setIsDownloading(true);
    downloadMutation.mutate({ fileId });
  };

  if (isPhoto) {
    if (photoMetadataQuery.isLoading) {
      return <FileDisplaySkeleton display={display} />;
    }

    if (isDeletedLocally || photoMetadata?.isDeleted) {
      return <PhotoUnavailableCard className={className} reason="deleted" />;
    }

    if (photoMetadataQuery.error || !photoMetadata) {
      return (
        <PhotoUnavailableCard
          className={className}
          reason="unavailable"
          onRetry={() => void photoMetadataQuery.refetch()}
          isRetrying={photoMetadataQuery.isFetching}
          triggerId={triggerId}
        />
      );
    }

    return (
      <PhotoFileDisplay
        fileId={fileId}
        metadata={photoMetadata}
        className={className}
        display={display}
        triggerId={triggerId}
        onRetry={async () => {
          await photoMetadataQuery.refetch();
        }}
        isRetrying={photoMetadataQuery.isFetching}
        onDeleted={() => setIsDeletedLocally(true)}
      />
    );
  }

  if (isDeletedLocally || Boolean(videoMetadata?.isDeleted)) {
    return (
      <Card className={cn("border-muted", className)}>
        <CardContent className="p-3">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Video className="h-4 w-4" />
            <span className="text-sm">Video deleted</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (
    (shouldCheckVideo && videoMetadataQuery.isLoading) ||
    (!videoMetadata && documentMetadataQuery.isLoading)
  ) {
    return <FileDisplaySkeleton display={display} />;
  }

  if (videoMetadata) {
    return (
      <VideoFileDisplay
        fileId={fileId}
        metadata={videoMetadata}
        className={className}
        display={display}
        triggerId={triggerId}
        onDeleted={() => setIsDeletedLocally(true)}
      />
    );
  }

  const fileMetadata = documentMetadataQuery.data;

  if (
    documentMetadataQuery.error ||
    (!fileMetadata && !documentMetadataQuery.isLoading)
  ) {
    return (
      <Card className={`border-destructive/50 ${className}`}>
        <CardContent className="p-3">
          <div className="flex items-center gap-2 text-destructive-strong">
            <File className="h-4 w-4" />
            <span className="text-sm">File not found or access denied</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!fileMetadata) {
    return <FileDisplaySkeleton display={display} />;
  }

  const getFileIcon = (mimeType: string, iconClassName?: string) => {
    if (mimeType.startsWith("image/")) {
      return (
        <FileImage
          className={cn(
            "h-4 w-4 text-blue-500 inline align-middle",
            iconClassName,
          )}
        />
      );
    }
    if (mimeType === "application/pdf") {
      return (
        <FileText
          className={cn(
            "h-4 w-4 text-red-500 inline align-middle",
            iconClassName,
          )}
        />
      );
    }
    return (
      <File
        className={cn(
          "h-4 w-4 text-gray-500 inline align-middle",
          iconClassName,
        )}
      />
    );
  };

  const isExpired = Boolean(
    fileMetadata.expiresAt && new Date(fileMetadata.expiresAt) < new Date(),
  );

  return (
    <div className="flex items-center">
      <Popover>
        <PopoverTrigger asChild>
          {display === "chat" ? (
            <button
              type="button"
              data-chat-media="document"
              className={cn(
                "flex w-full max-w-[300px] items-center gap-3 rounded-xl border bg-card p-2.5 text-left shadow-xs transition-colors hover:bg-accent/30",
                className,
              )}
              aria-label={`Open file ${fileMetadata.originalName}`}
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                {getFileIcon(fileMetadata.mimeType, "h-5 w-5")}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">
                  {fileMetadata.originalName}
                </span>
                <span
                  className={cn(
                    "block text-xs",
                    isExpired
                      ? "text-destructive-strong"
                      : "text-muted-foreground",
                  )}
                >
                  {isExpired
                    ? "Expired"
                    : formatFileSize(fileMetadata.fileSize)}
                </span>
              </span>
              <Download
                className="size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </button>
          ) : (
            <div className="flex items-baseline gap-2 w-full cursor-pointer hover:bg-accent/50 rounded-md p-1 transition-colors">
              <div className="shrink-0">
                {getFileIcon(fileMetadata.mimeType)}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium line-clamp-2">
                  {fileMetadata.originalName}
                </p>
                {isExpired && (
                  <p className="text-xs text-destructive-strong">Expired</p>
                )}
              </div>
            </div>
          )}
        </PopoverTrigger>
        <PopoverContent className="w-60">
          <div className="space-y-4">
            <div className="flex justify-start items-baseline gap-2">
              <div>{getFileIcon(fileMetadata.mimeType, "size-6")}</div>
              <h4 className="font-medium text-lg leading-tight mx-auto break-all line-clamp-2">
                {fileMetadata.originalName}
              </h4>
            </div>
            <div className="space-y-2">
              <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-sm">
                <span className="text-subtle-foreground text-right">Size:</span>
                <span className="font-medium">
                  {formatFileSize(fileMetadata.fileSize)}
                </span>

                <span className="text-subtle-foreground text-right">Type:</span>
                <span className="font-medium truncate">
                  {fileMetadata.mimeType}
                </span>

                <span className="text-subtle-foreground text-right">
                  Downloads:
                </span>
                <span className="font-medium">
                  {fileMetadata.downloadCount}{" "}
                  {fileMetadata.downloadCount === 1 ? "time" : "times"}
                </span>

                <span className="text-subtle-foreground text-right">
                  Uploaded:
                </span>
                <span className="font-medium">
                  {new Date(fileMetadata.uploadedAt).toLocaleDateString()}
                </span>

                {fileMetadata.expiresAt && (
                  <>
                    <span className="text-subtle-foreground text-right">
                      Expires:
                    </span>
                    <span
                      className={cn(
                        "font-medium",
                        isExpired ? "text-destructive-strong" : "",
                      )}
                    >
                      {new Date(fileMetadata.expiresAt).toLocaleDateString()}
                      {isExpired && " (Expired)"}
                    </span>
                  </>
                )}
              </div>
            </div>
            <Button
              onClick={handleDownload}
              disabled={isDownloading || isExpired}
              className="w-full gap-2"
            >
              {isDownloading ? (
                <Spinner size="sm" />
              ) : (
                <Download className="size-4" />
              )}
              Download
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

type VideoMetadata = {
  id: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
  durationSeconds: number | null;
  downloadCount: number;
  uploadedAt: Date | string;
  expiresAt: Date | string | null;
  isDeleted: boolean;
  thumbnailUrl: string | null;
};

function VideoFileDisplay({
  fileId,
  metadata,
  className,
  display,
  triggerId,
  onDeleted,
}: {
  fileId: string;
  metadata: VideoMetadata;
  className?: string;
  display: FileDisplayAppearance;
  triggerId?: string;
  onDeleted: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [hasRetriedPlayback, setHasRetriedPlayback] = useState(false);
  const [thumbnailFailed, setThumbnailFailed] = useState(false);

  const playbackQuery = api.video.getPlaybackUrl.useQuery(
    { fileId },
    {
      enabled: isOpen,
      retry: false,
      staleTime: 14 * 60 * 1000,
      refetchOnWindowFocus: false,
    },
  );

  const downloadMutation = api.video.getDownloadUrl.useMutation({
    onSuccess: (data) => {
      const link = document.createElement("a");
      link.href = data.downloadUrl;
      link.download = metadata.originalName || "video";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success("Video download started");
    },
    onError: () => {
      toast.error("Failed to download video");
    },
  });

  const canDelete = usePermission({ response: ["delete"] });
  const deleteMutation = api.video.delete.useMutation({
    onSuccess: () => {
      toast.success("Video deleted");
      setIsOpen(false);
      onDeleted();
    },
    onError: () => {
      toast.error("Failed to delete video");
    },
  });

  useEffect(() => {
    if (!isOpen) {
      setHasRetriedPlayback(false);
    }
  }, [isOpen]);

  useEffect(() => {
    setThumbnailFailed(false);
  }, [metadata.thumbnailUrl]);

  const handlePlaybackError = () => {
    if (!hasRetriedPlayback) {
      setHasRetriedPlayback(true);
      void playbackQuery.refetch();
    }
  };

  return (
    <div className="flex items-center">
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          {display === "chat" ? (
            <button
              id={triggerId}
              type="button"
              data-chat-media="video"
              className={cn(
                "group block w-full max-w-[280px] overflow-hidden rounded-xl border bg-card text-left shadow-xs transition-colors hover:bg-accent/30",
                className,
              )}
              aria-label={`Play video ${metadata.originalName}`}
            >
              <span className="relative block aspect-video w-full overflow-hidden bg-emphasis">
                {metadata.thumbnailUrl && !thumbnailFailed ? (
                  <img
                    src={metadata.thumbnailUrl}
                    alt=""
                    width={480}
                    height={270}
                    loading="eager"
                    decoding="async"
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                    onError={() => setThumbnailFailed(true)}
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center bg-emphasis text-muted-foreground">
                    <Video className="size-6" aria-hidden="true" />
                  </span>
                )}

                <span
                  aria-hidden="true"
                  className="absolute inset-0 bg-linear-to-t from-black/35 via-transparent to-transparent"
                />
                <span
                  aria-hidden="true"
                  className="absolute left-1/2 top-1/2 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-foreground shadow-md transition-transform duration-150 group-hover:scale-105"
                >
                  <Play className="size-5" />
                </span>
                <span className="absolute bottom-2 right-2 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white">
                  {formatVideoDuration(metadata.durationSeconds)}
                </span>
              </span>

              <span className="flex items-center justify-between gap-2 border-t border-border/60 px-2.5 py-1.5">
                <span className="truncate text-xs font-medium">
                  {metadata.originalName}
                </span>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {formatFileSize(metadata.fileSize)}
                </span>
              </span>
            </button>
          ) : display === "thumbnail" ? (
            <button
              id={triggerId}
              type="button"
              className={cn(
                "group flex w-full items-center gap-3 rounded-lg p-0 text-left",
                className,
              )}
              aria-label={`Play video ${metadata.originalName}`}
            >
              <span className="video-thumb-image relative shrink-0 overflow-hidden rounded-lg bg-emphasis">
                {metadata.thumbnailUrl && !thumbnailFailed ? (
                  <img
                    src={metadata.thumbnailUrl}
                    alt=""
                    width={480}
                    height={270}
                    loading="lazy"
                    decoding="async"
                    className="video-thumb-poster h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                    onError={() => setThumbnailFailed(true)}
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center bg-emphasis text-muted-foreground">
                    <Video className="size-5" aria-hidden="true" />
                  </span>
                )}

                <span
                  aria-hidden="true"
                  className="absolute inset-0 bg-linear-to-t from-black/25 to-transparent"
                />
              </span>

              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium group-hover:underline group-hover:underline-offset-4">
                  {metadata.originalName}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {formatVideoDuration(metadata.durationSeconds)} ·{" "}
                  {formatFileSize(metadata.fileSize)}
                </span>
              </span>
            </button>
          ) : (
            <button
              id={triggerId}
              type="button"
              className={cn(
                "flex w-full items-center gap-2 rounded-md p-1 text-left transition-colors hover:bg-accent/50",
                className,
              )}
              aria-label={`Play video ${metadata.originalName}`}
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-emphasis">
                <Play className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">
                  {metadata.originalName}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {formatVideoDuration(metadata.durationSeconds)} ·{" "}
                  {formatFileSize(metadata.fileSize)}
                </span>
              </span>
            </button>
          )}
        </PopoverTrigger>
        <PopoverContent className="w-[min(90vw,22rem)] space-y-3">
          <div className="flex items-center gap-2">
            <Video className="size-4 shrink-0" aria-hidden="true" />
            <h4 className="min-w-0 flex-1 truncate text-sm font-medium">
              {metadata.originalName}
            </h4>
          </div>

          {playbackQuery.data?.playbackUrl ? (
            // biome-ignore lint/a11y/useMediaCaption: clips are recorded by respondents without captions
            <video
              className="max-h-64 w-full rounded-md bg-black"
              controls
              playsInline
              preload="metadata"
              src={playbackQuery.data.playbackUrl}
              aria-label={`Video answer: ${metadata.originalName}`}
              onError={handlePlaybackError}
            />
          ) : playbackQuery.isLoading ? (
            <div className="flex aspect-video items-center justify-center rounded-md bg-muted">
              <Spinner size="sm" label="Loading video" />
            </div>
          ) : (
            <p className="text-sm text-destructive-strong">
              Could not load the video. Try again.
            </p>
          )}

          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
            <span className="text-subtle-foreground">Duration</span>
            <span className="text-right font-medium">
              {formatVideoDuration(metadata.durationSeconds)}
            </span>
            <span className="text-subtle-foreground">Size</span>
            <span className="text-right font-medium">
              {formatFileSize(metadata.fileSize)}
            </span>
            <span className="text-subtle-foreground">Uploaded</span>
            <span className="text-right font-medium">
              {new Date(metadata.uploadedAt).toLocaleDateString()}
            </span>
          </div>

          <div className="flex gap-2">
            <Button
              variant="outline"
              className="flex-1 gap-2"
              onClick={() => downloadMutation.mutate({ fileId })}
              disabled={downloadMutation.isPending}
            >
              {downloadMutation.isPending ? (
                <Spinner size="sm" />
              ) : (
                <Download className="size-4" />
              )}
              Download
            </Button>

            {canDelete && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="ghost"
                    className="gap-2 text-destructive-strong hover:text-destructive-strong"
                    disabled={deleteMutation.isPending}
                  >
                    <Trash2 className="size-4" />
                    Delete
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete this video?</AlertDialogTitle>
                    <AlertDialogDescription>
                      The response keeps the answer, but the video can no longer
                      be played or downloaded. This frees the organization's
                      video storage.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={(event) => {
                        event.preventDefault();
                        deleteMutation.mutate({ fileId });
                      }}
                      disabled={deleteMutation.isPending}
                    >
                      {deleteMutation.isPending ? (
                        <Spinner size="sm" label="Deleting" />
                      ) : (
                        "Delete video"
                      )}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

type PhotoMetadata = {
  id: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
  downloadCount: number;
  uploadedAt: Date | string;
  expiresAt: Date | string | null;
  isDeleted: boolean;
  viewUrl: string | null;
};

function getPhotoDownloadHref(fileId: string) {
  return `${getPhotoAnswerPath(fileId)}?download=1`;
}

function triggerPhotoDownload(fileId: string) {
  const link = document.createElement("a");
  link.href = getPhotoDownloadHref(fileId);
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function PhotoUnavailableCard({
  className,
  reason,
  onRetry,
  isRetrying,
  triggerId,
}: {
  className?: string;
  reason: "deleted" | "unavailable";
  onRetry?: () => void;
  isRetrying?: boolean;
  triggerId?: string;
}) {
  return (
    <Card
      className={cn("border-muted", className)}
      data-photo-unavailable={reason}
    >
      <CardContent className="flex items-center justify-between gap-2 p-3">
        <div className="flex items-center gap-2 text-muted-foreground">
          <ImageOff className="h-4 w-4" aria-hidden="true" />
          <div>
            <span className="block text-sm font-medium">Photo unavailable</span>
            {reason === "deleted" && (
              <span className="block text-xs">This photo was deleted.</span>
            )}
          </div>
        </div>
        {onRetry && (
          <Button
            id={triggerId}
            type="button"
            size="sm"
            variant="outline"
            onClick={onRetry}
            disabled={isRetrying}
          >
            {isRetrying ? "Retrying…" : "Retry"}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

export function PhotoLoadErrorCard({
  fileId,
  metadata,
  className,
  onRetry,
  isRetrying,
  triggerId,
}: {
  fileId: string;
  metadata: PhotoMetadata;
  className?: string;
  onRetry: () => Promise<void> | void;
  isRetrying: boolean;
  triggerId?: string;
}) {
  return (
    <Card className={cn("border-muted", className)} data-photo-load-error>
      <CardContent className="flex items-center gap-2 p-3">
        <ImageOff
          className="h-4 w-4 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <span className="block text-sm font-medium">
            Could not load the photo.
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {metadata.originalName}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            id={triggerId}
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void onRetry()}
            disabled={isRetrying}
          >
            {isRetrying ? "Retrying…" : "Retry"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => triggerPhotoDownload(fileId)}
            aria-label={`Download photo ${metadata.originalName}`}
          >
            <Download className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function PhotoDownloadTile({
  fileId,
  metadata,
  className,
  display,
  triggerId,
}: {
  fileId: string;
  metadata: PhotoMetadata;
  className?: string;
  display: FileDisplayAppearance;
  triggerId?: string;
}) {
  if (display === "chat") {
    return (
      <button
        id={triggerId}
        type="button"
        data-chat-media="photo"
        data-photo-download-tile
        onClick={() => triggerPhotoDownload(fileId)}
        className={cn(
          "flex w-full max-w-[280px] flex-col gap-2 rounded-xl border bg-card p-4 text-left shadow-xs transition-colors hover:bg-accent/30 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          className,
        )}
        aria-label={`Download photo ${metadata.originalName}`}
      >
        <span className="flex size-10 items-center justify-center rounded-lg bg-muted">
          <ImageIcon
            className="size-5 text-muted-foreground"
            aria-hidden="true"
          />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">
            {metadata.originalName}
          </span>
          <span className="block text-xs text-muted-foreground">
            {formatFileSize(metadata.fileSize)}
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
          <Download className="size-3.5" aria-hidden="true" />
          Download photo
        </span>
      </button>
    );
  }

  return (
    <button
      id={triggerId}
      type="button"
      data-photo-download-tile
      onClick={() => triggerPhotoDownload(fileId)}
      className={cn(
        "group flex w-full items-center gap-3 rounded-lg border border-dashed p-2 text-left transition-colors hover:bg-accent/50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        className,
      )}
      aria-label={`Download photo ${metadata.originalName}`}
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-emphasis text-muted-foreground">
        <ImageIcon className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">
          {metadata.originalName}
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {formatFileSize(metadata.fileSize)} · Download photo
        </span>
      </span>
      <Download
        className="size-4 shrink-0 text-muted-foreground"
        aria-hidden="true"
      />
    </button>
  );
}

function PhotoFileDisplay({
  fileId,
  metadata,
  className,
  display,
  triggerId,
  onDeleted,
  onRetry,
  isRetrying,
}: {
  fileId: string;
  metadata: PhotoMetadata;
  className?: string;
  display: FileDisplayAppearance;
  triggerId?: string;
  onDeleted: () => void;
  onRetry: () => Promise<void> | void;
  isRetrying: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  const canDelete = usePermission({ response: ["delete"] });
  const deleteMutation = api.photo.delete.useMutation({
    onSuccess: () => {
      toast.success("Photo deleted");
      setIsOpen(false);
      onDeleted();
    },
    onError: () => {
      toast.error("Failed to delete photo");
    },
  });

  useEffect(() => {
    setImageFailed(false);
  }, [metadata.viewUrl]);

  const viewUrl = metadata.viewUrl ?? undefined;
  const isHeic = isHeicOrHeifMimeType(metadata.mimeType);
  const imageUnavailable = !viewUrl || imageFailed;
  const handleRetry = async () => {
    await onRetry();
    setImageFailed(false);
  };

  if (imageUnavailable && !isOpen) {
    if (isHeic) {
      return (
        <PhotoDownloadTile
          fileId={fileId}
          metadata={metadata}
          className={className}
          display={display}
          triggerId={triggerId}
        />
      );
    }

    return (
      <PhotoLoadErrorCard
        fileId={fileId}
        metadata={metadata}
        className={className}
        onRetry={handleRetry}
        isRetrying={isRetrying}
        triggerId={triggerId}
      />
    );
  }

  const trigger =
    display === "chat" ? (
      <button
        id={triggerId}
        type="button"
        data-chat-media="photo"
        className={cn(
          "group block w-full max-w-[280px] overflow-hidden rounded-xl border bg-card text-left shadow-xs transition-colors hover:bg-accent/30 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          className,
        )}
        aria-label={`View photo ${metadata.originalName}`}
      >
        <span className="relative block aspect-[4/3] w-full overflow-hidden bg-emphasis">
          {viewUrl ? (
            <img
              src={viewUrl}
              alt={metadata.originalName}
              loading="eager"
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-200 motion-reduce:transition-none group-hover:scale-[1.02]"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-muted-foreground">
              <Spinner size="sm" label="Loading photo" />
            </span>
          )}
        </span>
        <span className="flex items-center justify-between gap-2 border-t border-border/60 px-2.5 py-1.5">
          <span className="truncate text-xs font-medium">
            {metadata.originalName}
          </span>
          <span className="shrink-0 text-[11px] text-muted-foreground">
            {formatFileSize(metadata.fileSize)}
          </span>
        </span>
      </button>
    ) : display === "thumbnail" ? (
      <button
        id={triggerId}
        type="button"
        className={cn(
          "group flex w-full items-center gap-3 rounded-lg p-0 text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          className,
        )}
        aria-label={`View photo ${metadata.originalName}`}
      >
        <span className="photo-thumb-image relative shrink-0 overflow-hidden rounded-lg bg-emphasis">
          {viewUrl ? (
            <img
              src={viewUrl}
              alt={metadata.originalName}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-200 motion-reduce:transition-none group-hover:scale-[1.03]"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-muted-foreground">
              <ImageIcon className="size-5" aria-hidden="true" />
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium group-hover:underline group-hover:underline-offset-4">
            {metadata.originalName}
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {formatFileSize(metadata.fileSize)}
          </span>
        </span>
      </button>
    ) : (
      <button
        id={triggerId}
        type="button"
        className={cn(
          "flex w-full items-center gap-2 rounded-md p-1 text-left transition-colors hover:bg-accent/50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          className,
        )}
        aria-label={`View photo ${metadata.originalName}`}
      >
        <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-emphasis">
          {viewUrl ? (
            <img
              src={viewUrl}
              alt=""
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <ImageIcon className="size-4" aria-hidden="true" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">
            {metadata.originalName}
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {formatFileSize(metadata.fileSize)}
          </span>
        </span>
      </button>
    );

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-[min(92vw,56rem)] border-none bg-transparent p-0 shadow-none [&>button]:text-foreground">
        <DialogTitle className="sr-only">Photo preview</DialogTitle>
        <DialogDescription className="sr-only">
          Preview, download or delete this photo answer.
        </DialogDescription>
        <div className="space-y-3 rounded-xl bg-card p-4 text-card-foreground shadow-2xl">
          <div className="min-w-0 pr-8">
            <h4 className="truncate text-sm font-medium">
              {metadata.originalName}
            </h4>
            <p className="text-xs text-muted-foreground">
              {formatFileSize(metadata.fileSize)} ·{" "}
              {new Date(metadata.uploadedAt).toLocaleDateString()}
            </p>
          </div>

          <div className="flex max-h-[70vh] min-h-48 items-center justify-center overflow-auto rounded-lg bg-black">
            {viewUrl && !imageFailed ? (
              <img
                src={viewUrl}
                alt={metadata.originalName}
                className="max-h-[70vh] w-auto max-w-full object-contain"
                onError={() => setImageFailed(true)}
              />
            ) : (
              <div className="flex flex-col items-center gap-3 p-6 text-center">
                <ImageOff className="size-8 text-white/70" aria-hidden="true" />
                <p className="text-sm text-white/80">
                  Could not load the photo.
                </p>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleRetry()}
                    disabled={isRetrying}
                    className="border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white"
                  >
                    {isRetrying ? "Retrying…" : "Retry"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => triggerPhotoDownload(fileId)}
                    className="border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white"
                  >
                    Download
                  </Button>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              className="gap-2"
              onClick={() => triggerPhotoDownload(fileId)}
            >
              <Download className="size-4" />
              Download
            </Button>

            {canDelete && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="ghost"
                    className="gap-2 text-destructive-strong hover:text-destructive-strong"
                    disabled={deleteMutation.isPending}
                  >
                    <Trash2 className="size-4" />
                    Delete
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete this photo?</AlertDialogTitle>
                    <AlertDialogDescription>
                      The response keeps the answer, but the photo can no longer
                      be viewed or downloaded. This frees the organization's
                      photo storage.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={(event) => {
                        event.preventDefault();
                        deleteMutation.mutate({ fileId });
                      }}
                      disabled={deleteMutation.isPending}
                    >
                      {deleteMutation.isPending ? (
                        <Spinner size="sm" label="Deleting" />
                      ) : (
                        "Delete photo"
                      )}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function formatVideoDuration(durationSeconds: number | null | undefined) {
  if (!durationSeconds || durationSeconds < 1) {
    return "Video";
  }

  const minutes = Math.floor(durationSeconds / 60);
  const seconds = Math.floor(durationSeconds % 60);
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function FileDisplaySkeleton({
  display = "compact",
}: {
  display?: FileDisplayAppearance;
}) {
  if (display === "thumbnail") {
    return (
      <div className="flex items-center gap-3">
        <Skeleton className="video-thumb-image rounded-lg" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-20" />
        </div>
      </div>
    );
  }

  if (display === "chat") {
    return (
      <div className="w-full max-w-[280px] space-y-2">
        <Skeleton className="aspect-video w-full rounded-xl" />
        <Skeleton className="h-3 w-32" />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 flex-1">
      <Skeleton className="h-4 w-4 shrink-0" />
      <div className="flex-1">
        <Skeleton className="h-4 w-24" />
      </div>
    </div>
  );
}

FileDisplay.Skeleton = FileDisplaySkeleton;
