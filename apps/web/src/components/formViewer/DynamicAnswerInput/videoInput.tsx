"use client";

import { cn } from "@/lib/utils";
import { api } from "@/trpc/react";
import { type ViewerTranslator, formatFileSize } from "@convoform/common";
import {
  VIDEO_LIMITS,
  type VideoInputConfigSchema,
  normalizeVideoMimeType,
} from "@convoform/db/src/schema";
import { Button } from "@convoform/ui";
import { Camera, RefreshCw, Upload, Video } from "lucide-react";
import { motion } from "motion/react";
import {
  type ChangeEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useFormContext } from "../formContext";
import {
  getAccentFocusClass,
  getButtonChromeClasses,
  getPrimaryButtonClasses,
} from "../formDesignStyles";
import type { InputProps } from "./";
import { DesignPreviewContinueButton } from "./designPreviewContinue";
import {
  clampVideoDuration,
  formatRemainingTime,
  generateVideoPoster,
  getRecorderConstraints,
  getRecorderOptions,
  getVideoSizeSoftStopBytes,
  hasReachedVideoSizeSoftStop,
  pickSupportedVideoMimeType,
  validateVideoFile,
} from "./videoRecorderHelpers";

type Props = InputProps & {
  inputConfiguration: VideoInputConfigSchema;
};

type Translate = ViewerTranslator["t"];

type RecorderState =
  | "idle"
  | "requesting-permission"
  | "permission-error"
  | "preview"
  | "recording"
  | "review"
  | "validating"
  | "uploading"
  | "upload-failed"
  | "submitted";

type CaptureSource = "recorder" | "gallery";

function isVideoOverlayState(state: RecorderState) {
  return (
    state === "recording" ||
    state === "review" ||
    state === "uploading" ||
    state === "upload-failed"
  );
}

class VideoUploadCancelledError extends Error {
  constructor() {
    super("Upload cancelled");
    this.name = "VideoUploadCancelledError";
  }
}

class VideoStorageError extends Error {
  code: "tooLargeForStorage" | "storageUnreachable" | "uploadFailed";

  constructor(code: VideoStorageError["code"], message: string) {
    super(message);
    this.name = "VideoStorageError";
    this.code = code;
  }
}

function mapCameraError(error: unknown, t: Translate) {
  const name = error instanceof Error ? error.name : "";
  const message = error instanceof Error ? error.message : "";

  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return t("video.error.permissionBlocked");
  }

  if (
    name === "NotFoundError" ||
    name === "DevicesNotFoundError" ||
    name === "OverconstrainedError"
  ) {
    return t("video.error.notFound");
  }

  if (name === "NotReadableError" || name === "TrackStartError") {
    return t("video.error.cameraBusy");
  }

  if (name === "SecurityError" || message.includes("secure context")) {
    return t("video.error.insecure");
  }

  if (message.includes("microphone")) {
    return t("video.error.microphoneRequired");
  }

  return t("video.error.startFailed");
}

function mapUploadError(error: unknown, t: Translate) {
  if (error instanceof VideoUploadCancelledError) {
    return t("video.error.uploadCancelled");
  }

  if (error instanceof VideoStorageError) {
    if (error.code === "tooLargeForStorage") {
      return t("video.error.storageTooLarge");
    }
    if (error.code === "storageUnreachable") {
      return t("video.error.storageUnreachable");
    }
    return t("video.error.uploadFailed");
  }

  const message = error instanceof Error ? error.message : "";

  if (message.toLowerCase().includes("longer than")) {
    return t("video.error.tooLongUpload");
  }

  if (message.toLowerCase().includes("too large")) {
    return t("video.error.tooLarge", {
      limit: formatFileSize(VIDEO_LIMITS.MAX_FILE_SIZE),
    });
  }

  if (
    message.toLowerCase().includes("can't accept videos") ||
    message.toLowerCase().includes("quota")
  ) {
    return t("video.error.quota");
  }

  if (message.toLowerCase().includes("unsupported")) {
    return t("video.error.unsupported");
  }

  return t("video.error.uploadFailed");
}

type VideoFileValidationFailure = Extract<
  Awaited<ReturnType<typeof validateVideoFile>>,
  { isValid: false }
>;

function mapFileValidationError(
  result: VideoFileValidationFailure,
  t: Translate,
  config: VideoInputConfigSchema,
) {
  switch (result.code) {
    case "unsupported":
      return t("video.error.fileUnsupported");
    case "tooLarge":
      return t("video.error.fileTooLarge", {
        size: formatFileSize(result.sizeBytes ?? 0),
        limit: formatFileSize(VIDEO_LIMITS.MAX_FILE_SIZE),
      });
    case "unreadable":
      return t("video.error.fileUnreadable");
    case "tooLong":
      return t("video.error.fileTooLong", {
        duration: Math.ceil(result.durationSeconds ?? 0),
        limit: config.maxDurationSeconds,
      });
  }
}

const stopShellMotion = {
  initial: { opacity: 0.4, scale: 0.84 },
  animate: { opacity: 1, scale: 1 },
  transition: { duration: 0.45, ease: "easeOut" as const },
};

const startPulseMotion = {
  initial: { opacity: 0.75, scale: 0.7 },
  animate: { opacity: 0, scale: 1.4 },
  transition: { duration: 1, delay: 0.15, ease: "easeOut" as const },
};

const startNoteMotion = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: [0, 1, 1, 0], y: [6, 0, 0, -6] },
  transition: {
    duration: 2.4,
    times: [0, 0.1, 0.78, 1],
    ease: "easeInOut" as const,
  },
};

function uploadBlobWithProgress(options: {
  url: string;
  headers: Record<string, string>;
  blob: Blob;
  onProgress: (percent: number) => void;
  onRequestCreated: (abort: () => void) => void;
}) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", options.url);

    for (const [name, value] of Object.entries(options.headers)) {
      xhr.setRequestHeader(name, value);
    }

    options.onRequestCreated(() => xhr.abort());

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        options.onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        options.onProgress(100);
        resolve();
        return;
      }

      reject(
        new VideoStorageError(
          xhr.status === 413 ? "tooLargeForStorage" : "uploadFailed",
          xhr.status === 413
            ? "This video is too large for storage."
            : "Upload failed. Check your connection and try again.",
        ),
      );
    };

    xhr.onerror = () => {
      console.error("Video upload request failed", {
        status: xhr.status,
        statusText: xhr.statusText,
        url: options.url.split("?")[0],
      });
      reject(
        new VideoStorageError(
          "storageUnreachable",
          "Video storage is not reachable. Check your connection and try again.",
        ),
      );
    };

    xhr.onabort = () => reject(new VideoUploadCancelledError());

    xhr.send(options.blob);
  });
}

export function VideoInput({
  inputConfiguration,
  submitAnswer,
  currentField,
  currentQuestion,
}: Readonly<Props>) {
  const { convoFormHook, t, resolveField, currentFormDesign, previewMode } =
    useFormContext();
  const theme = currentFormDesign.theme;
  const isInertPreview = previewMode === "design" || previewMode === "ai";
  const accentFocusClass = getAccentFocusClass(theme);
  const { conversation } = convoFormHook;
  const resolvedField = currentField ? resolveField(currentField) : undefined;
  const helpText = resolvedField?.helpText ?? inputConfiguration.helpText;
  const conversationId = conversation?.id;
  const fieldId = currentField?.id;
  const maxDurationSeconds = inputConfiguration.maxDurationSeconds ?? 60;
  const quality = inputConfiguration.quality ?? "standard";
  const cameraSetting = inputConfiguration.camera ?? "choice";

  const [state, setState] = useState<RecorderState>("idle");
  const [canRecord, setCanRecord] = useState(false);
  const [supportedMimeType, setSupportedMimeType] = useState("");
  const [facingMode, setFacingMode] = useState<"user" | "environment">(
    cameraSetting === "environment" ? "environment" : "user",
  );
  const [videoInputCount, setVideoInputCount] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [remainingSeconds, setRemainingSeconds] = useState(maxDurationSeconds);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [capturedDuration, setCapturedDuration] = useState(0);
  const [capturedSource, setCapturedSource] =
    useState<CaptureSource>("recorder");
  const [uploadProgress, setUploadProgress] = useState(0);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordedBytesRef = useRef(0);
  const startedAtRef = useRef(0);
  const finalDurationRef = useRef(0);
  const stopReasonRef = useRef<"manual" | "duration" | "size" | "hidden">(
    "manual",
  );
  const stoppingRef = useRef(false);
  const submittingRef = useRef(false);
  const abortUploadRef = useRef<(() => void) | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const previewRef = useRef<HTMLVideoElement | null>(null);
  const focusRef = useRef<HTMLButtonElement | null>(null);
  const statusRef = useRef<HTMLDivElement | null>(null);
  const hasMountedRef = useRef(false);
  const lastAnnouncedRemainingRef = useRef(maxDurationSeconds);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const createUploadMutation = api.video.createUpload.useMutation();
  const completeUploadMutation = api.video.completeUpload.useMutation();

  const releaseStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (previewRef.current) {
      previewRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    const isSupported =
      window.isSecureContext !== false &&
      typeof navigator.mediaDevices?.getUserMedia === "function" &&
      typeof MediaRecorder !== "undefined";
    const mimeType =
      isSupported && typeof MediaRecorder.isTypeSupported === "function"
        ? pickSupportedVideoMimeType((mime) =>
            MediaRecorder.isTypeSupported(mime),
          )
        : "";

    setCanRecord(isSupported && Boolean(mimeType));
    setSupportedMimeType(mimeType);
  }, []);

  // Mirror the live front camera only in the preview. The recorded file is
  // never mirrored.
  useEffect(() => {
    if (
      (state !== "preview" && state !== "recording") ||
      !previewRef.current ||
      !streamRef.current
    ) {
      return;
    }

    previewRef.current.srcObject = streamRef.current;
    void previewRef.current.play().catch(() => {
      // Autoplay may be blocked; the preview still shows the first frame.
    });
  }, [state]);

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }

    const target =
      state === "requesting-permission" || state === "validating"
        ? statusRef.current
        : focusRef.current;
    const frame = requestAnimationFrame(() => target?.focus());
    return () => cancelAnimationFrame(frame);
  }, [state]);

  useEffect(() => {
    if (state !== "recording") {
      return;
    }

    const interval = window.setInterval(() => {
      const elapsed = Math.max(0, (Date.now() - startedAtRef.current) / 1000);
      const remaining = Math.max(0, maxDurationSeconds - elapsed);
      setElapsedSeconds(clampVideoDuration(elapsed));
      setRemainingSeconds(Math.ceil(remaining));

      const roundedRemaining = Math.ceil(remaining);
      if (roundedRemaining <= 30 && lastAnnouncedRemainingRef.current > 30) {
        setAnnouncement(t("video.announcement.remaining.30"));
      }
      if (roundedRemaining <= 10 && lastAnnouncedRemainingRef.current > 10) {
        setAnnouncement(t("video.announcement.remaining.10"));
      }
      lastAnnouncedRemainingRef.current = roundedRemaining;

      if (remaining <= 0) {
        stopRecording("duration");
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [maxDurationSeconds, state, t]);

  useEffect(() => {
    if (state !== "uploading") {
      return;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [state]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState !== "hidden") {
        return;
      }

      if (state === "recording") {
        stopRecording("hidden");
      } else if (state === "preview") {
        releaseStream();
        setState("idle");
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [releaseStream, state]);

  // The recording and review views are full-screen. Lock the page behind them
  // so a stray scroll cannot move the form while the camera is live.
  useEffect(() => {
    if (!isVideoOverlayState(state)) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [state]);

  // Keep keyboard focus inside the full-screen recording/review dialog. The
  // page behind is still in the DOM, so without this a Tab could land on a
  // control that is visually covered by the camera view.
  useEffect(() => {
    if (!isVideoOverlayState(state)) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") {
        return;
      }

      const dialog = document.querySelector<HTMLElement>(
        '[role="dialog"][aria-modal="true"]',
      );
      if (!dialog) {
        return;
      }

      const focusables = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), video[controls], [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0);

      if (focusables.length === 0) {
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!first || !last) {
        return;
      }

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [state]);

  useEffect(() => {
    return () => {
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        // Detach handlers before stopping: the component is going away, so
        // there is no UI left to update.
        recorder.onstop = null;
        recorder.onerror = null;
        recorder.stop();
      }
      releaseStream();
      abortUploadRef.current?.();
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, [releaseStream]);

  useEffect(() => {
    if (state === "requesting-permission") {
      setAnnouncement(t("video.announcement.requesting"));
    } else if (state === "validating") {
      setAnnouncement(t("video.announcement.checking"));
    } else if (state === "review") {
      setAnnouncement(t("video.announcement.readyReview"));
    } else if (state === "uploading") {
      setAnnouncement(t("video.announcement.uploading"));
    } else if (state === "upload-failed") {
      setAnnouncement(t("video.announcement.uploadFailed"));
    } else if (state === "submitted") {
      setAnnouncement(t("video.announcement.submitted"));
    }
  }, [state, t]);

  const discardCapture = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setCapturedBlob(null);
    setCapturedUrl(null);
    setCapturedDuration(0);
    setErrorMessage(null);
  }, []);

  const acquireCamera = useCallback(
    async (nextFacingMode: "user" | "environment") => {
      setErrorMessage(null);
      releaseStream();
      setState("requesting-permission");

      try {
        const effectiveFacingMode =
          cameraSetting === "choice" ? nextFacingMode : cameraSetting;
        const stream = await navigator.mediaDevices.getUserMedia(
          getRecorderConstraints({
            quality,
            camera: effectiveFacingMode,
          }),
        );

        if (stream.getAudioTracks().length === 0) {
          stream.getTracks().forEach((track) => track.stop());
          throw new Error("microphone");
        }

        streamRef.current = stream;
        setFacingMode(effectiveFacingMode);
        setState("preview");
        setAnnouncement(t("video.announcement.cameraReady"));

        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          setVideoInputCount(
            devices.filter((device) => device.kind === "videoinput").length,
          );
        } catch {
          setVideoInputCount(0);
        }
      } catch (error) {
        releaseStream();
        setErrorMessage(mapCameraError(error, t));
        setState("permission-error");
      }
    },
    [cameraSetting, quality, releaseStream, t],
  );

  const stopRecording = useCallback(
    (reason: "manual" | "duration" | "size" | "hidden") => {
      const recorder = recorderRef.current;
      if (!recorder || recorder.state === "inactive" || stoppingRef.current) {
        return;
      }

      stoppingRef.current = true;
      stopReasonRef.current = reason;
      const elapsed = Math.max(0, (Date.now() - startedAtRef.current) / 1000);
      finalDurationRef.current = Math.min(
        Math.round(elapsed),
        maxDurationSeconds,
      );
      recorder.stop();
    },
    [maxDurationSeconds],
  );

  useEffect(() => {
    if (state !== "recording") {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }

      event.preventDefault();
      stopRecording("manual");
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [state, stopRecording]);

  const handleRecorderStop = useCallback(() => {
    const recorder = recorderRef.current;
    const mimeType = recorder?.mimeType || supportedMimeType || "video/webm";
    const blob = new Blob(chunksRef.current, { type: mimeType });
    const duration = finalDurationRef.current;
    const reason = stopReasonRef.current;

    releaseStream();
    recorderRef.current = null;
    stoppingRef.current = false;

    if (duration < 1 || blob.size < 1) {
      chunksRef.current = [];
      recordedBytesRef.current = 0;
      setErrorMessage(
        reason === "hidden"
          ? t("video.error.recordingLeftPage")
          : t("video.error.tooShort"),
      );
      setState("permission-error");
      return;
    }

    const url = URL.createObjectURL(blob);
    objectUrlRef.current = url;
    setCapturedBlob(blob);
    setCapturedUrl(url);
    setCapturedDuration(duration);
    setCapturedSource("recorder");

    if (reason === "size") {
      setErrorMessage(
        t("video.error.sizeLimit", {
          limit: formatFileSize(getVideoSizeSoftStopBytes()),
        }),
      );
    } else if (reason === "duration") {
      setErrorMessage(
        t("video.error.durationLimit", { seconds: maxDurationSeconds }),
      );
    } else {
      setErrorMessage(null);
    }

    setState("review");
  }, [maxDurationSeconds, releaseStream, supportedMimeType, t]);

  const startRecording = useCallback(() => {
    const stream = streamRef.current;
    if (!stream) {
      return;
    }

    let recorder: MediaRecorder;

    try {
      recorder = new MediaRecorder(
        stream,
        getRecorderOptions({ quality, mimeType: supportedMimeType }),
      );
    } catch {
      setErrorMessage(t("video.error.recorderStart"));
      setState("permission-error");
      return;
    }

    chunksRef.current = [];
    recordedBytesRef.current = 0;
    finalDurationRef.current = 0;
    stoppingRef.current = false;
    startedAtRef.current = Date.now();
    lastAnnouncedRemainingRef.current = maxDurationSeconds;
    setRemainingSeconds(maxDurationSeconds);
    setElapsedSeconds(0);
    setErrorMessage(null);
    setAnnouncement(t("video.announcement.recordingStarted"));
    setState("recording");

    recorder.ondataavailable = (event) => {
      if (!event.data || event.data.size < 1) {
        return;
      }

      chunksRef.current.push(event.data);
      recordedBytesRef.current += event.data.size;

      if (
        hasReachedVideoSizeSoftStop(recordedBytesRef.current) &&
        recorder.state === "recording"
      ) {
        stopRecording("size");
      }
    };

    recorder.onstop = handleRecorderStop;
    recorder.onerror = () => {
      setErrorMessage(t("video.error.recordingUnexpected"));
      if (recorder.state === "inactive") {
        handleRecorderStop();
      } else {
        stopRecording("manual");
      }
    };

    const handleTrackEnded = () => {
      if (recorder.state === "recording") {
        stopRecording("manual");
      }
    };
    stream
      .getVideoTracks()
      .forEach((track) =>
        track.addEventListener("ended", handleTrackEnded, { once: true }),
      );

    recorderRef.current = recorder;
    recorder.start(1000);
  }, [
    handleRecorderStop,
    maxDurationSeconds,
    quality,
    stopRecording,
    supportedMimeType,
    t,
  ]);

  const retake = useCallback(() => {
    discardCapture();
    if (capturedSource === "recorder" && canRecord) {
      void acquireCamera(facingMode);
      return;
    }

    setState("idle");
  }, [acquireCamera, canRecord, capturedSource, discardCapture, facingMode]);

  const handleFileSelection = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) {
        return;
      }

      discardCapture();
      setState("validating");
      setAnnouncement(t("video.announcement.checking"));

      const result = await validateVideoFile(file, inputConfiguration);
      if (!result.isValid) {
        setErrorMessage(mapFileValidationError(result, t, inputConfiguration));
        setState("idle");
        return;
      }

      const url = URL.createObjectURL(file);
      objectUrlRef.current = url;
      setCapturedBlob(file);
      setCapturedUrl(url);
      setCapturedDuration(result.durationSeconds);
      setCapturedSource("gallery");
      setErrorMessage(null);
      setState("review");
    },
    [discardCapture, inputConfiguration, t],
  );

  const uploadVideo = useCallback(async () => {
    if (!capturedBlob || !conversationId || !fieldId || submittingRef.current) {
      return;
    }

    submittingRef.current = true;
    setErrorMessage(null);
    setUploadProgress(0);
    setState("uploading");

    const durationSeconds = Math.max(1, Math.round(capturedDuration));

    try {
      const mimeType =
        normalizeVideoMimeType(capturedBlob.type) ||
        normalizeVideoMimeType(supportedMimeType) ||
        "video/webm";

      const posterBlob = await generateVideoPoster(capturedBlob);
      const thumbnailRequest =
        posterBlob && posterBlob.size <= VIDEO_LIMITS.MAX_THUMBNAIL_SIZE
          ? { mimeType: posterBlob.type, sizeBytes: posterBlob.size }
          : undefined;

      const upload = await createUploadMutation.mutateAsync({
        conversationId,
        fieldId,
        mimeType,
        sizeBytes: capturedBlob.size,
        durationSeconds,
        thumbnail: thumbnailRequest,
      });

      await uploadBlobWithProgress({
        url: upload.url,
        headers: upload.headers,
        blob: capturedBlob,
        onProgress: setUploadProgress,
        onRequestCreated: (abort) => {
          abortUploadRef.current = abort;
        },
      });

      let thumbnailKey: string | undefined;

      if (posterBlob && upload.thumbnail) {
        try {
          await uploadBlobWithProgress({
            url: upload.thumbnail.url,
            headers: upload.thumbnail.headers,
            blob: posterBlob,
            onProgress: () => {
              // The poster is tiny; the main progress bar tracks the video.
            },
            onRequestCreated: () => {
              // The poster is not cancelled separately from the video upload.
            },
          });
          thumbnailKey = upload.thumbnail.key;
        } catch (error) {
          // The poster is a nice-to-have; never fail the video answer for it.
          console.warn("Video thumbnail upload failed:", error);
        }
      }

      const completed = await completeUploadMutation.mutateAsync({
        conversationId,
        fieldId,
        key: upload.key,
        durationSeconds,
        thumbnailKey,
      });

      await submitAnswer(completed.fileId);
      setState("submitted");
    } catch (error) {
      console.error("Video upload failed:", error);
      setErrorMessage(mapUploadError(error, t));
      setState("upload-failed");
    } finally {
      abortUploadRef.current = null;
      submittingRef.current = false;
    }
  }, [
    capturedBlob,
    capturedDuration,
    completeUploadMutation,
    conversationId,
    createUploadMutation,
    fieldId,
    submitAnswer,
    supportedMimeType,
    t,
  ]);

  const cancelUpload = () => {
    abortUploadRef.current?.();
  };

  const startOver = () => {
    discardCapture();
    setErrorMessage(null);
    setState("idle");
  };

  const hasMultipleCameras = cameraSetting === "choice" && videoInputCount > 1;

  const isBusy = state === "uploading" || state === "submitted";

  if (isInertPreview) {
    return (
      <div
        className="w-full min-w-0 space-y-4"
        data-video-state="design-preview"
      >
        {helpText && (
          <p className="text-sm text-muted-foreground">{helpText}</p>
        )}

        <div className="flex flex-col gap-3">
          <Button
            type="button"
            disabled
            className={cn(
              "h-12 w-full gap-2 px-6 text-base sm:w-auto",
              ...getPrimaryButtonClasses(theme),
            )}
          >
            {canRecord ? (
              <Video className="size-4" />
            ) : (
              <Camera className="size-4" />
            )}
            {canRecord
              ? t("video.idle.recordVideo")
              : t("video.idle.recordWithCamera")}
          </Button>

          <div className="max-w-prose space-y-1">
            <p className="text-sm">
              {canRecord
                ? t("video.idle.recordHint", { seconds: maxDurationSeconds })
                : t("video.idle.recordHintNoSupport")}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("video.idle.sizeHint", {
                limit: formatFileSize(VIDEO_LIMITS.MAX_FILE_SIZE),
              })}
            </p>
          </div>

          {allowGalleryUpload(inputConfiguration) && (
            <button
              type="button"
              disabled
              className="inline-flex min-h-11 cursor-not-allowed items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 opacity-60"
            >
              <Upload className="size-4" />
              {t("video.idle.uploadVideo")}
            </button>
          )}

          <DesignPreviewContinueButton
            submitAnswer={submitAnswer}
            className="h-12 w-full gap-2 px-6 text-base sm:w-auto"
          />
        </div>
      </div>
    );
  }

  const recordingProgress = Math.min(
    (elapsedSeconds / Math.max(maxDurationSeconds, 1)) * 100,
    100,
  );
  const ringCircumference = 2 * Math.PI * 54;

  const recordingOverlay =
    state === "recording" && typeof document !== "undefined"
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t("video.overlay.recording")}
            className="fixed left-0 top-0 z-50 flex h-[100dvh] w-full flex-col overflow-hidden bg-black text-white"
          >
            <p role="status" aria-live="polite" className="sr-only">
              {announcement}
            </p>
            <video
              ref={previewRef}
              autoPlay
              muted
              playsInline
              aria-label={t("video.overlay.liveAria")}
              className={cn(
                "absolute inset-0 h-full w-full object-contain",
                cameraSetting === "choice" &&
                  facingMode === "user" &&
                  "scale-x-[-1]",
              )}
            />

            <header
              className="relative z-10 flex flex-col gap-3 bg-gradient-to-b from-black/85 via-black/55 to-transparent px-5 pb-20"
              style={{ paddingTop: "max(1rem, env(safe-area-inset-top))" }}
            >
              <div className="flex items-center">
                <span className="inline-flex items-center gap-2 rounded-full border border-destructive/40 bg-destructive/20 px-2.5 py-1.5 text-[13px] font-semibold">
                  <span
                    aria-hidden="true"
                    className="size-2 animate-pulse rounded-full bg-destructive motion-reduce:animate-none"
                  />
                  {t("video.overlay.recordingBadge")}
                </span>
              </div>

              {(currentQuestion || resolvedField?.fieldName || helpText) && (
                <div className="max-w-[65ch] space-y-1">
                  {(currentQuestion || resolvedField?.fieldName) && (
                    <p className="line-clamp-2 text-sm font-medium text-white/90 [text-shadow:0_1px_6px_rgba(0,0,0,0.75)]">
                      {currentQuestion || resolvedField?.fieldName}
                    </p>
                  )}
                  {helpText && (
                    <p className="line-clamp-2 text-xs text-white/75 [text-shadow:0_1px_4px_rgba(0,0,0,0.75)]">
                      {helpText}
                    </p>
                  )}
                </div>
              )}
            </header>

            <div
              className="relative z-10 mt-auto flex flex-col items-center gap-2 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-5 pt-24"
              style={{
                paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
              }}
            >
              <motion.div
                {...stopShellMotion}
                className="group relative flex size-[8.5rem] items-center justify-center"
              >
                <motion.span
                  aria-hidden="true"
                  {...startPulseMotion}
                  className="pointer-events-none absolute inset-0 rounded-full border-2 border-destructive/60"
                />

                <div className="pointer-events-none absolute bottom-full left-1/2 mb-3 -translate-x-1/2">
                  <motion.p
                    aria-hidden="true"
                    {...startNoteMotion}
                    className="whitespace-nowrap rounded-full bg-destructive px-3 py-1.5 text-xs font-semibold text-white shadow-lg"
                  >
                    {t("video.overlay.recordingStarted")}
                  </motion.p>
                </div>

                <div
                  className="pointer-events-none absolute inset-0 z-20 transition-[filter] duration-150 group-hover:drop-shadow-[0_0_8px_rgba(239,68,68,0.55)]"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(recordingProgress)}
                  aria-label={t("video.overlay.recordingProgressAria", {
                    elapsed: elapsedSeconds,
                    max: maxDurationSeconds,
                  })}
                >
                  <svg
                    aria-hidden="true"
                    className="size-full -rotate-90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]"
                    viewBox="0 0 120 120"
                  >
                    <circle
                      cx="60"
                      cy="60"
                      r="54"
                      fill="none"
                      strokeWidth={6}
                      className="stroke-white/60"
                    />
                    <circle
                      cx="60"
                      cy="60"
                      r="54"
                      fill="none"
                      strokeWidth={6}
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={
                        ringCircumference * (1 - recordingProgress / 100)
                      }
                      className="stroke-destructive transition-[stroke-dashoffset] duration-1000 motion-reduce:transition-none"
                    />
                  </svg>
                </div>

                <button
                  ref={focusRef}
                  type="button"
                  onClick={() => stopRecording("manual")}
                  aria-label={t("video.overlay.stopAria", {
                    remaining: formatRemainingTime(remainingSeconds),
                  })}
                  className="group/stop relative z-10 flex size-28 flex-col items-center justify-center gap-1.5 rounded-full bg-black/60 text-white shadow-2xl backdrop-blur-md transition-[background-color,box-shadow,transform] duration-150 hover:bg-black/75 hover:shadow-[0_0_0_1px_rgba(255,255,255,0.2),0_10px_30px_rgba(0,0,0,0.45)] focus-visible:bg-black/75 focus-visible:shadow-[0_0_0_1px_rgba(255,255,255,0.2),0_10px_30px_rgba(0,0,0,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black active:scale-95"
                >
                  <span className="relative block h-[26px] w-full">
                    <span className="absolute inset-0 flex items-center justify-center text-[26px] font-semibold leading-none tracking-[-0.02em] tabular-nums [text-shadow:0_1px_5px_rgba(0,0,0,0.7)] transition-[opacity,transform] duration-150 group-hover/stop:-translate-y-[5px] group-hover/stop:opacity-0 group-focus-visible/stop:-translate-y-[5px] group-focus-visible/stop:opacity-0">
                      {formatRemainingTime(remainingSeconds)}
                    </span>
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 flex translate-y-1 items-center justify-center text-[18px] font-semibold tracking-[0.01em] text-white opacity-0 transition-[opacity,transform] duration-150 group-hover/stop:translate-y-0 group-hover/stop:opacity-100 group-focus-visible/stop:translate-y-0 group-focus-visible/stop:opacity-100"
                    >
                      {t("video.overlay.stop")}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="size-4 rounded-[3px] bg-white transition-transform duration-150 group-hover/stop:scale-[1.2] group-focus-visible/stop:scale-[1.2]"
                  />
                </button>
              </motion.div>

              <p className="text-xs text-white/80">
                {t("video.overlay.autoStop", {
                  seconds: maxDurationSeconds,
                  size: formatFileSize(getVideoSizeSoftStopBytes()),
                })}
              </p>
            </div>
          </div>,
          document.body,
        )
      : null;

  const reviewOverlay =
    (state === "review" ||
      state === "uploading" ||
      state === "upload-failed") &&
    capturedUrl &&
    typeof document !== "undefined"
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={
              state === "uploading"
                ? t("video.overlay.uploadingAria")
                : state === "upload-failed"
                  ? t("video.overlay.uploadFailedAria")
                  : t("video.overlay.reviewAria")
            }
            className="fixed left-0 top-0 z-50 flex h-[100dvh] w-full flex-col bg-black text-white"
          >
            <p role="status" aria-live="polite" className="sr-only">
              {announcement}
            </p>
            <header
              className="flex items-center justify-between gap-4 px-5 pb-3"
              style={{ paddingTop: "max(1rem, env(safe-area-inset-top))" }}
            >
              <div>
                <p className="text-sm font-medium">
                  {state === "uploading"
                    ? t("video.review.uploadingTitle")
                    : state === "upload-failed"
                      ? t("video.review.failedTitle")
                      : t("video.review.title")}
                </p>
                <p className="text-xs text-white/60">
                  {formatRemainingTime(Math.round(capturedDuration))} ·{" "}
                  {capturedBlob
                    ? formatFileSize(capturedBlob.size)
                    : formatFileSize(0)}
                </p>
              </div>
            </header>

            <div className="relative flex min-h-0 flex-1 items-center justify-center px-3">
              {/* biome-ignore lint/a11y/useMediaCaption: respondent-recorded clips have no captions */}
              <video
                src={capturedUrl}
                controls
                playsInline
                preload="metadata"
                aria-label={t("video.overlay.recordedAria")}
                className="max-h-full max-w-full rounded-xl bg-black object-contain"
              />
              {state === "uploading" && (
                <span className="pointer-events-none absolute left-4 top-4 inline-flex items-center gap-2 rounded-full bg-black/55 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
                  <span
                    aria-hidden="true"
                    className="size-3 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none"
                  />
                  {t("video.review.uploadingBadge")}
                </span>
              )}
            </div>

            <footer
              className="space-y-3 px-5 pt-4"
              style={{
                paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
              }}
            >
              {state === "uploading" ? (
                <>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span>
                      {uploadProgress >= 100
                        ? t("video.review.finishing")
                        : t("video.review.uploading")}
                    </span>
                    <span className="tabular-nums text-white/70">
                      {uploadProgress}%
                    </span>
                  </div>
                  <div
                    className="h-1 w-full overflow-hidden rounded-full bg-white/20"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={uploadProgress}
                    aria-label={t("video.review.uploadProgressAria", {
                      percent: uploadProgress,
                    })}
                  >
                    <div
                      className={cn(
                        "h-full rounded-full transition-[width] duration-300",
                        uploadProgress >= 100 ? "bg-emerald-400" : "bg-white",
                      )}
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                  <p className="text-center text-xs text-white/60">
                    {t("video.review.keepOpen")}
                  </p>
                  <Button
                    ref={focusRef}
                    type="button"
                    variant="outline"
                    onClick={cancelUpload}
                    className="min-h-11 w-full border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white focus-visible:ring-white focus-visible:ring-offset-black"
                  >
                    {t("video.review.cancelUpload")}
                  </Button>
                </>
              ) : state === "upload-failed" ? (
                <>
                  {errorMessage && (
                    <p role="alert" className="text-sm text-red-300">
                      {errorMessage}
                    </p>
                  )}
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Button
                      ref={focusRef}
                      type="button"
                      onClick={() => void uploadVideo()}
                      className="min-h-12 flex-1 bg-white text-foreground hover:bg-white/90 focus-visible:ring-white focus-visible:ring-offset-black"
                    >
                      {t("video.review.retryUpload")}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={startOver}
                      className="min-h-12 flex-1 border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white focus-visible:ring-white focus-visible:ring-offset-black"
                    >
                      {t("video.review.recordAgain")}
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  {errorMessage && (
                    <p role="alert" className="text-sm text-red-300">
                      {errorMessage}
                    </p>
                  )}
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Button
                      ref={focusRef}
                      type="button"
                      onClick={() => void uploadVideo()}
                      disabled={!conversationId || !fieldId}
                      className="min-h-12 flex-1 bg-white text-foreground hover:bg-white/90 focus-visible:ring-white focus-visible:ring-offset-black"
                    >
                      {t("video.review.useVideo")}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={retake}
                      className="min-h-12 flex-1 border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white focus-visible:ring-white focus-visible:ring-offset-black"
                    >
                      {t("video.review.retake")}
                    </Button>
                  </div>
                </>
              )}
            </footer>
          </div>,
          document.body,
        )
      : null;

  return (
    <div className="w-full min-w-0 space-y-4" data-video-state={state}>
      {!isVideoOverlayState(state) && (
        <p role="status" aria-live="polite" className="sr-only">
          {announcement}
        </p>
      )}

      {!isVideoOverlayState(state) && helpText && (
        <p className="text-sm text-muted-foreground">{helpText}</p>
      )}

      {state === "idle" && (
        <div className="flex flex-col gap-3">
          {canRecord ? (
            <Button
              ref={focusRef}
              type="button"
              onClick={() => void acquireCamera(facingMode)}
              disabled={!conversationId || isBusy}
              className={cn(
                "h-12 w-full gap-2 px-6 text-base sm:w-auto",
                ...getPrimaryButtonClasses(theme),
              )}
            >
              <Video className="size-4" />
              {t("video.idle.recordVideo")}
            </Button>
          ) : (
            <Button
              ref={focusRef}
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className={cn(
                "h-12 w-full gap-2 px-6 text-base sm:w-auto",
                ...getPrimaryButtonClasses(theme),
              )}
            >
              <Camera className="size-4" />
              {t("video.idle.recordWithCamera")}
            </Button>
          )}

          <div className="max-w-prose space-y-1">
            <p className="text-sm">
              {canRecord
                ? t("video.idle.recordHint", { seconds: maxDurationSeconds })
                : t("video.idle.recordHintNoSupport")}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("video.idle.sizeHint", {
                limit: formatFileSize(VIDEO_LIMITS.MAX_FILE_SIZE),
              })}
            </p>
            {errorMessage && <ErrorMessage message={errorMessage} />}
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            {allowGalleryUpload(inputConfiguration) && (
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  accentFocusClass,
                )}
              >
                <Upload className="size-4" />
                {t("video.idle.uploadVideo")}
              </button>
            )}
            {canRecord && (
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  accentFocusClass,
                )}
              >
                <Camera className="size-4" />
                {t("video.idle.recordWithCamera")}
              </button>
            )}
          </div>
        </div>
      )}

      {state === "requesting-permission" && (
        <div
          ref={statusRef}
          tabIndex={-1}
          className="flex min-h-11 items-center gap-2 rounded-xl border p-4 text-sm focus:outline-none"
        >
          <span className="size-2 animate-pulse rounded-full bg-foreground motion-reduce:animate-none" />
          {t("video.state.requesting")}
        </div>
      )}

      {state === "validating" && (
        <div
          ref={statusRef}
          tabIndex={-1}
          className="flex min-h-11 items-center gap-2 rounded-xl border p-4 text-sm focus:outline-none"
        >
          <span className="size-2 animate-pulse rounded-full bg-foreground motion-reduce:animate-none" />
          {t("video.state.validating")}
        </div>
      )}

      {state === "permission-error" && (
        <div className="space-y-3 rounded-xl border p-4">
          {errorMessage && <ErrorMessage message={errorMessage} />}

          <div className="flex flex-wrap gap-2">
            {canRecord && (
              <Button
                ref={focusRef}
                type="button"
                onClick={() => void acquireCamera(facingMode)}
                className={cn(
                  "min-h-11 gap-2",
                  ...getPrimaryButtonClasses(theme),
                )}
              >
                <RefreshCw className="size-4" />
                {t("video.state.retryCamera")}
              </Button>
            )}

            <Button
              ref={!canRecord ? focusRef : undefined}
              type="button"
              variant="outline"
              onClick={() => cameraInputRef.current?.click()}
              className={cn("min-h-11 gap-2", ...getButtonChromeClasses(theme))}
            >
              <Camera className="size-4" />
              {t("video.idle.recordWithCamera")}
            </Button>

            {allowGalleryUpload(inputConfiguration) && (
              <Button
                type="button"
                variant="outline"
                onClick={() => galleryInputRef.current?.click()}
                className={cn(
                  "min-h-11 gap-2",
                  ...getButtonChromeClasses(theme),
                )}
              >
                <Upload className="size-4" />
                {t("video.idle.uploadVideo")}
              </Button>
            )}
          </div>
        </div>
      )}

      {state === "preview" && (
        <div className="flex flex-col items-center gap-4">
          <video
            ref={previewRef}
            autoPlay
            muted
            playsInline
            aria-label={t("video.overlay.liveAria")}
            className={cn(
              "aspect-video w-full max-w-full rounded-xl bg-black object-cover",
              cameraSetting === "choice" &&
                facingMode === "user" &&
                "scale-x-[-1]",
            )}
          />

          <div className="flex flex-col items-center gap-1">
            <motion.button
              ref={focusRef}
              layoutId="capture-control"
              transition={{
                type: "spring",
                stiffness: 260,
                damping: 30,
                mass: 0.9,
              }}
              type="button"
              onClick={startRecording}
              aria-label={t("video.preview.startAria")}
              className={cn(
                "flex size-[4.5rem] shrink-0 items-center justify-center rounded-full border-4 border-border bg-background transition-transform hover:border-foreground/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-95",
                accentFocusClass,
              )}
            >
              <motion.span
                layoutId="capture-shape"
                className="size-12 rounded-full bg-destructive"
              />
            </motion.button>

            <div className="flex items-center gap-4">
              <Button
                type="button"
                variant="ghost"
                className={cn(
                  "min-h-11 px-2",
                  ...getButtonChromeClasses(theme),
                )}
                onClick={() => {
                  releaseStream();
                  setState("idle");
                }}
              >
                {t("video.preview.cancel")}
              </Button>

              {hasMultipleCameras && (
                <Button
                  type="button"
                  variant="ghost"
                  className={cn(
                    "min-h-11 gap-2 px-2",
                    ...getButtonChromeClasses(theme),
                  )}
                  onClick={() =>
                    void acquireCamera(
                      facingMode === "user" ? "environment" : "user",
                    )
                  }
                >
                  <RefreshCw className="size-4" />
                  {t("video.preview.switchCamera")}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {recordingOverlay}
      {reviewOverlay}

      {state === "submitted" && (
        <div className="flex items-center gap-2 rounded-xl border p-4 text-sm">
          <Video className="size-4" />
          {t("video.submitted")}
        </div>
      )}

      <input
        ref={cameraInputRef}
        type="file"
        accept="video/*"
        capture={cameraSetting === "choice" ? undefined : cameraSetting}
        className="hidden"
        onChange={handleFileSelection}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={handleFileSelection}
      />
    </div>
  );
}

function allowGalleryUpload(inputConfiguration: VideoInputConfigSchema) {
  return inputConfiguration.allowGalleryUpload === true;
}

function ErrorMessage({ message }: { message: string }) {
  return (
    <p role="alert" className="text-sm text-destructive-strong">
      {message}
    </p>
  );
}
