"use client";

import { cn } from "@/lib/utils";
import { api } from "@/trpc/react";
import { type ViewerTranslator, formatFileSize } from "@convoform/common";
import {
  PHOTO_ACCEPT_ATTRIBUTE,
  PHOTO_LIMITS,
  type PhotoInputConfigSchema,
  type PhotoSource,
  normalizePhotoMimeType,
} from "@convoform/db/src/schema";
import { Button } from "@convoform/ui";
import {
  Camera,
  Check,
  Image as ImageIcon,
  RefreshCw,
  Upload,
} from "lucide-react";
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
  captureVideoFrameAsJpeg,
  getPhotoCameraConstraints,
  getPhotoCaptureAttribute,
  getPhotoSourceActions,
  processPhotoFile,
} from "./photoHelpers";

type Props = InputProps & {
  inputConfiguration: PhotoInputConfigSchema;
};

type Translate = ViewerTranslator["t"];

type PhotoState =
  | "idle"
  | "requesting-permission"
  | "camera"
  | "permission-error"
  | "processing"
  | "review"
  | "uploading"
  | "upload-failed"
  | "submitted";

type CaptureSource = "camera" | "upload" | "native-camera";

type CameraErrorCode =
  | "permission"
  | "notFound"
  | "busy"
  | "insecure"
  | "failed";

function isPhotoOverlayState(state: PhotoState) {
  return (
    state === "camera" ||
    state === "review" ||
    state === "uploading" ||
    state === "upload-failed"
  );
}

class PhotoUploadCancelledError extends Error {
  constructor() {
    super("Upload cancelled");
    this.name = "PhotoUploadCancelledError";
  }
}

class PhotoStorageError extends Error {
  code: "tooLargeForStorage" | "storageUnreachable" | "uploadFailed";

  constructor(code: PhotoStorageError["code"], message: string) {
    super(message);
    this.name = "PhotoStorageError";
    this.code = code;
  }
}

function mapCameraError(
  error: unknown,
  t: Translate,
  source: PhotoSource,
): { message: string; code: CameraErrorCode } {
  const name = error instanceof Error ? error.name : "";
  const message = error instanceof Error ? error.message : "";

  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return {
      code: "permission",
      message:
        source === "camera"
          ? t("photo.error.permissionBlockedCameraOnly")
          : t("photo.error.permissionBlocked"),
    };
  }

  if (
    name === "NotFoundError" ||
    name === "DevicesNotFoundError" ||
    name === "OverconstrainedError"
  ) {
    return {
      code: "notFound",
      message:
        source === "camera"
          ? t("photo.error.notFoundCameraOnly")
          : t("photo.error.notFound"),
    };
  }

  if (name === "NotReadableError" || name === "TrackStartError") {
    return {
      code: "busy",
      message: t("photo.error.cameraBusy"),
    };
  }

  if (name === "SecurityError" || message.includes("secure context")) {
    return {
      code: "insecure",
      message: t("photo.error.insecure"),
    };
  }

  return {
    code: "failed",
    message: t("photo.error.startFailed"),
  };
}

function mapUploadError(error: unknown, t: Translate) {
  if (error instanceof PhotoUploadCancelledError) {
    return t("photo.error.uploadCancelled");
  }

  if (error instanceof PhotoStorageError) {
    if (error.code === "tooLargeForStorage") {
      return t("photo.error.storageTooLarge");
    }
    if (error.code === "storageUnreachable") {
      return t("photo.error.storageUnreachable");
    }
    return t("photo.error.uploadFailed");
  }

  const message = error instanceof Error ? error.message : "";
  const lower = message.toLowerCase();

  if (lower.includes("too large")) {
    return t("photo.error.tooLargeUpload");
  }

  if (lower.includes("can't accept photos") || lower.includes("quota")) {
    return t("photo.error.quota");
  }

  if (lower.includes("unsupported")) {
    return t("photo.error.unsupported");
  }

  return t("photo.error.uploadFailed");
}

function mapProcessError(
  code: "unsupported" | "tooLarge" | "unreadable",
  sizeBytes: number,
  t: Translate,
) {
  if (code === "unsupported") {
    return t("photo.error.unsupported");
  }

  if (code === "tooLarge") {
    return t("photo.error.tooLarge", {
      size: formatFileSize(sizeBytes),
      limit: formatFileSize(PHOTO_LIMITS.MAX_INPUT_SIZE),
    });
  }

  return t("photo.error.unreadable");
}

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
        new PhotoStorageError(
          xhr.status === 413 ? "tooLargeForStorage" : "uploadFailed",
          xhr.status === 413
            ? "This photo is too large for storage."
            : "Upload failed. Check your connection and try again.",
        ),
      );
    };

    xhr.onerror = () => {
      console.error("Photo upload request failed", {
        status: xhr.status,
        statusText: xhr.statusText,
        url: options.url.split("?")[0],
      });
      reject(
        new PhotoStorageError(
          "storageUnreachable",
          "Photo storage is not reachable. Check your connection and try again.",
        ),
      );
    };

    xhr.onabort = () => reject(new PhotoUploadCancelledError());

    xhr.send(options.blob);
  });
}

export function PhotoInput({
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
  const helpText = resolvedField?.helpText ?? inputConfiguration?.helpText;
  const conversationId = conversation?.id;
  const fieldId = currentField?.id;

  const source: PhotoSource = inputConfiguration?.source ?? "both";
  const cameraSetting = inputConfiguration?.camera ?? "choice";
  const { canCapture, canUpload } = getPhotoSourceActions(source);

  const [state, setState] = useState<PhotoState>("idle");
  const [cameraSupported, setCameraSupported] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">(
    cameraSetting === "environment" ? "environment" : "user",
  );
  const [cameraInputCount, setCameraInputCount] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cameraErrorCode, setCameraErrorCode] =
    useState<CameraErrorCode | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [capturedMimeType, setCapturedMimeType] = useState("");
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [capturedSource, setCapturedSource] = useState<CaptureSource>("camera");
  const [previewFailed, setPreviewFailed] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const streamRef = useRef<MediaStream | null>(null);
  const previewRef = useRef<HTMLVideoElement | null>(null);
  const focusRef = useRef<HTMLButtonElement | null>(null);
  const statusRef = useRef<HTMLDivElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const abortUploadRef = useRef<(() => void) | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const submittingRef = useRef(false);
  const hasMountedRef = useRef(false);

  const createUploadMutation = api.photo.createUpload.useMutation();
  const completeUploadMutation = api.photo.completeUpload.useMutation();

  const releaseStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (previewRef.current) {
      previewRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    const supported =
      typeof navigator !== "undefined" &&
      typeof navigator.mediaDevices?.getUserMedia === "function";
    setCameraSupported(supported);
  }, []);

  // Bind the live stream to the camera preview. Only the front camera preview
  // is mirrored; the captured photo is never mirrored.
  useEffect(() => {
    if (state !== "camera" || !previewRef.current || !streamRef.current) {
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
      state === "requesting-permission" || state === "processing"
        ? statusRef.current
        : focusRef.current;
    const frame = requestAnimationFrame(() => target?.focus());
    return () => cancelAnimationFrame(frame);
  }, [state]);

  useEffect(() => {
    if (state === "requesting-permission") {
      setAnnouncement(t("photo.announcement.requesting"));
    } else if (state === "processing") {
      setAnnouncement(t("photo.announcement.processing"));
    } else if (state === "review") {
      setAnnouncement(t("photo.announcement.readyReview"));
    } else if (state === "uploading") {
      setAnnouncement(t("photo.announcement.uploading"));
    } else if (state === "upload-failed") {
      setAnnouncement(t("photo.announcement.uploadFailed"));
    } else if (state === "submitted") {
      setAnnouncement(t("photo.announcement.submitted"));
    }
  }, [state, t]);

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

  // Lock the page behind the full-screen camera and review dialogs.
  useEffect(() => {
    if (!isPhotoOverlayState(state)) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [state]);

  // Keep keyboard focus inside the full-screen dialog.
  useEffect(() => {
    if (!isPhotoOverlayState(state)) {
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
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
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
    if (state !== "camera") {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }

      event.preventDefault();
      releaseStream();
      setState("idle");
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [releaseStream, state]);

  useEffect(() => {
    return () => {
      releaseStream();
      abortUploadRef.current?.();
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, [releaseStream]);

  const discardCapture = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setCapturedBlob(null);
    setCapturedMimeType("");
    setCapturedUrl(null);
    setPreviewFailed(false);
    setErrorMessage(null);
    setUploadProgress(0);
  }, []);

  const acquireCamera = useCallback(
    async (nextFacingMode: "user" | "environment") => {
      setErrorMessage(null);
      setCameraErrorCode(null);

      if (typeof window !== "undefined" && window.isSecureContext === false) {
        setCameraErrorCode("insecure");
        setErrorMessage(t("photo.error.insecure"));
        setState("permission-error");
        return;
      }

      releaseStream();
      setState("requesting-permission");

      try {
        const effectiveFacingMode =
          cameraSetting === "choice" ? nextFacingMode : cameraSetting;
        const stream = await navigator.mediaDevices.getUserMedia(
          getPhotoCameraConstraints(effectiveFacingMode),
        );

        streamRef.current = stream;
        setFacingMode(effectiveFacingMode);
        setState("camera");
        setAnnouncement(t("photo.announcement.cameraReady"));

        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          setCameraInputCount(
            devices.filter((device) => device.kind === "videoinput").length,
          );
        } catch {
          setCameraInputCount(0);
        }
      } catch (error) {
        releaseStream();
        const mapped = mapCameraError(error, t, source);
        setCameraErrorCode(mapped.code);
        setErrorMessage(mapped.message);
        setState("permission-error");
      }
    },
    [cameraSetting, releaseStream, source, t],
  );

  const capturePhoto = useCallback(async () => {
    const video = previewRef.current;
    if (
      !video ||
      video.videoWidth < 1 ||
      video.videoHeight < 1 ||
      submittingRef.current
    ) {
      return;
    }

    submittingRef.current = true;
    setErrorMessage(null);
    setState("processing");

    try {
      const captured = await captureVideoFrameAsJpeg(video);
      releaseStream();

      const url = URL.createObjectURL(captured.blob);
      objectUrlRef.current = url;
      setCapturedBlob(captured.blob);
      setCapturedMimeType("image/jpeg");
      setCapturedUrl(url);
      setCapturedSource("camera");
      setPreviewFailed(false);
      setErrorMessage(null);
      setState("review");
    } catch (error) {
      console.error("Photo capture failed:", error);
      setErrorMessage(t("photo.error.processingFailed"));
      setState("camera");
    } finally {
      submittingRef.current = false;
    }
  }, [releaseStream, t]);

  const handleFileSelection = useCallback(
    async (
      event: ChangeEvent<HTMLInputElement>,
      captureSource: "upload" | "native-camera",
    ) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) {
        return;
      }

      discardCapture();
      setCameraErrorCode(null);
      setState("processing");

      const result = await processPhotoFile(file);
      if (!result.ok) {
        setErrorMessage(mapProcessError(result.code, file.size, t));
        setState("idle");
        return;
      }

      const url = URL.createObjectURL(result.blob);
      objectUrlRef.current = url;
      setCapturedBlob(result.blob);
      setCapturedMimeType(result.mimeType);
      setCapturedUrl(url);
      setCapturedSource(captureSource);
      setPreviewFailed(false);
      setErrorMessage(null);
      setState("review");
    },
    [discardCapture, t],
  );

  const uploadPhoto = useCallback(async () => {
    if (!capturedBlob || !conversationId || !fieldId || submittingRef.current) {
      return;
    }

    submittingRef.current = true;
    setErrorMessage(null);
    setUploadProgress(0);
    setState("uploading");

    try {
      const mimeType =
        normalizePhotoMimeType(capturedBlob.type) ||
        normalizePhotoMimeType(capturedMimeType) ||
        "image/jpeg";

      const upload = await createUploadMutation.mutateAsync({
        conversationId,
        fieldId,
        mimeType,
        sizeBytes: capturedBlob.size,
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

      const completed = await completeUploadMutation.mutateAsync({
        conversationId,
        fieldId,
        key: upload.key,
      });

      await submitAnswer(completed.fileId);
      setState("submitted");
    } catch (error) {
      console.error("Photo upload failed:", error);
      setErrorMessage(mapUploadError(error, t));
      setState("upload-failed");
    } finally {
      abortUploadRef.current = null;
      submittingRef.current = false;
    }
  }, [
    capturedBlob,
    capturedMimeType,
    completeUploadMutation,
    conversationId,
    createUploadMutation,
    fieldId,
    submitAnswer,
    t,
  ]);

  const cancelUpload = () => {
    abortUploadRef.current?.();
  };

  const retake = () => {
    const capturedFrom = capturedSource;
    discardCapture();

    if (capturedFrom === "camera" && canCapture) {
      if (cameraSupported) {
        void acquireCamera(facingMode);
      } else {
        setState("idle");
        cameraInputRef.current?.click();
      }
      return;
    }

    setState("idle");
    if (capturedFrom === "upload") {
      uploadInputRef.current?.click();
    } else if (capturedFrom === "native-camera") {
      cameraInputRef.current?.click();
    }
  };

  const handleTakePhotoClick = () => {
    if (cameraSupported) {
      void acquireCamera(facingMode);
      return;
    }

    cameraInputRef.current?.click();
  };

  const hasMultipleCameras = cameraSetting === "choice" && cameraInputCount > 1;
  const retakeLabel =
    capturedSource === "upload"
      ? t("photo.review.chooseAnother")
      : t("photo.review.retake");

  if (isInertPreview) {
    return (
      <div
        className="w-full min-w-0 space-y-4"
        data-photo-state="design-preview"
      >
        {helpText && (
          <p className="text-sm text-muted-foreground">{helpText}</p>
        )}

        <div className="flex flex-col gap-3">
          {canCapture && (
            <Button
              type="button"
              disabled
              className={cn(
                "h-12 w-full gap-2 px-6 text-base sm:w-auto",
                ...getPrimaryButtonClasses(theme),
              )}
            >
              <Camera className="size-4" />
              {t("photo.idle.takePhoto")}
            </Button>
          )}

          {canUpload && (
            <Button
              type="button"
              disabled
              variant={canCapture ? "outline" : "default"}
              className={cn(
                "h-12 w-full gap-2 px-6 text-base sm:w-auto",
                ...(canCapture
                  ? getButtonChromeClasses(theme)
                  : getPrimaryButtonClasses(theme)),
              )}
            >
              <Upload className="size-4" />
              {t("photo.idle.uploadPhoto")}
            </Button>
          )}

          <div className="max-w-prose space-y-1">
            <p className="text-sm">
              {t("photo.idle.hint", { edge: PHOTO_LIMITS.MAX_EDGE_PX })}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("photo.idle.sizeHint", {
                limit: formatFileSize(PHOTO_LIMITS.MAX_INPUT_SIZE),
              })}
            </p>
          </div>

          <DesignPreviewContinueButton
            submitAnswer={submitAnswer}
            className="h-12 w-full gap-2 px-6 text-base sm:w-auto"
          />
        </div>
      </div>
    );
  }

  const idleHint = canCapture
    ? cameraSupported
      ? t("photo.idle.hint", { edge: PHOTO_LIMITS.MAX_EDGE_PX })
      : source === "camera"
        ? t("photo.idle.cameraUnavailableCameraOnly")
        : t("photo.idle.cameraUnavailable")
    : t("photo.idle.hint", { edge: PHOTO_LIMITS.MAX_EDGE_PX });

  const cameraOverlay =
    state === "camera" && typeof document !== "undefined"
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t("photo.camera.aria")}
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
              aria-label={t("photo.camera.liveAria")}
              className={cn(
                "absolute inset-0 h-full w-full object-contain",
                facingMode === "user" && "scale-x-[-1]",
              )}
            />

            <header
              className="relative z-10 flex flex-col gap-2 bg-gradient-to-b from-black/85 via-black/55 to-transparent px-5 pb-20"
              style={{ paddingTop: "max(1rem, env(safe-area-inset-top))" }}
            >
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
              className="relative z-10 mt-auto flex flex-col items-center gap-4 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-5 pt-24"
              style={{
                paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
              }}
            >
              {errorMessage && (
                <p role="alert" className="text-sm text-red-300">
                  {errorMessage}
                </p>
              )}

              <button
                ref={focusRef}
                type="button"
                onClick={() => void capturePhoto()}
                aria-label={t("photo.camera.captureAria")}
                className={cn(
                  "flex size-20 items-center justify-center rounded-full border-4 border-white/80 bg-white/20 transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black active:scale-95 motion-reduce:transition-none",
                  accentFocusClass,
                )}
              >
                <span
                  aria-hidden="true"
                  className="size-14 rounded-full bg-white"
                />
              </button>

              <div className="flex items-center gap-4">
                <Button
                  type="button"
                  variant="ghost"
                  className={cn(
                    "min-h-11 px-3 text-white hover:bg-white/10 hover:text-white focus-visible:ring-white focus-visible:ring-offset-black",
                    ...getButtonChromeClasses(theme),
                  )}
                  onClick={() => {
                    releaseStream();
                    setErrorMessage(null);
                    setCameraErrorCode(null);
                    setState("idle");
                  }}
                >
                  {t("photo.camera.cancel")}
                </Button>

                {hasMultipleCameras && (
                  <Button
                    type="button"
                    variant="ghost"
                    className={cn(
                      "min-h-11 gap-2 px-3 text-white hover:bg-white/10 hover:text-white focus-visible:ring-white focus-visible:ring-offset-black",
                      ...getButtonChromeClasses(theme),
                    )}
                    onClick={() =>
                      void acquireCamera(
                        facingMode === "user" ? "environment" : "user",
                      )
                    }
                  >
                    <RefreshCw className="size-4" />
                    {t("photo.camera.switchCamera")}
                  </Button>
                )}
              </div>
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
                ? t("photo.review.uploadingTitle")
                : state === "upload-failed"
                  ? t("photo.review.failedTitle")
                  : t("photo.review.aria")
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
                    ? t("photo.review.uploadingTitle")
                    : state === "upload-failed"
                      ? t("photo.review.failedTitle")
                      : t("photo.review.title")}
                </p>
                <p className="text-xs text-white/60">
                  {capturedBlob
                    ? formatFileSize(capturedBlob.size)
                    : formatFileSize(0)}
                </p>
              </div>
            </header>

            <div className="relative flex min-h-0 flex-1 items-center justify-center px-3">
              {previewFailed ? (
                <div
                  data-photo-preview-fallback
                  className="flex max-w-sm flex-col items-center gap-3 rounded-xl border border-white/20 bg-white/5 p-6 text-center"
                >
                  <ImageIcon
                    className="size-10 text-white/80"
                    aria-hidden="true"
                  />
                  <p className="text-sm text-white/80">
                    {t("photo.review.noPreview")}
                  </p>
                </div>
              ) : (
                <img
                  src={capturedUrl}
                  alt={t("photo.review.alt")}
                  onError={() => setPreviewFailed(true)}
                  className="max-h-full max-w-full rounded-xl bg-black object-contain"
                />
              )}

              {state === "uploading" && (
                <span className="pointer-events-none absolute left-4 top-4 inline-flex items-center gap-2 rounded-full bg-black/55 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
                  <span
                    aria-hidden="true"
                    className="size-3 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none"
                  />
                  {t("photo.review.uploadingBadge")}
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
                        ? t("photo.review.finishing")
                        : t("photo.review.uploading")}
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
                    aria-label={t("photo.review.uploadProgressAria", {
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
                    {t("photo.review.keepOpen")}
                  </p>
                  <Button
                    ref={focusRef}
                    type="button"
                    variant="outline"
                    onClick={cancelUpload}
                    className="min-h-11 w-full border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white focus-visible:ring-white focus-visible:ring-offset-black"
                  >
                    {t("photo.review.cancelUpload")}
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
                      onClick={() => void uploadPhoto()}
                      className="min-h-12 flex-1 bg-white text-foreground hover:bg-white/90 focus-visible:ring-white focus-visible:ring-offset-black"
                    >
                      {t("photo.review.retryUpload")}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={retake}
                      className="min-h-12 flex-1 border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white focus-visible:ring-white focus-visible:ring-offset-black"
                    >
                      {retakeLabel}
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
                      onClick={() => void uploadPhoto()}
                      disabled={!conversationId || !fieldId}
                      className="min-h-12 flex-1 bg-white text-foreground hover:bg-white/90 focus-visible:ring-white focus-visible:ring-offset-black"
                    >
                      {t("photo.review.usePhoto")}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={retake}
                      className="min-h-12 flex-1 border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white focus-visible:ring-white focus-visible:ring-offset-black"
                    >
                      {retakeLabel}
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
    <div className="w-full min-w-0 space-y-4" data-photo-state={state}>
      {!isPhotoOverlayState(state) && (
        <p role="status" aria-live="polite" className="sr-only">
          {announcement}
        </p>
      )}

      {!isPhotoOverlayState(state) && helpText && (
        <p className="text-sm text-muted-foreground">{helpText}</p>
      )}

      {state === "idle" && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {canCapture && (
              <Button
                ref={canCapture ? focusRef : undefined}
                type="button"
                onClick={handleTakePhotoClick}
                disabled={!conversationId}
                className={cn(
                  "h-12 w-full gap-2 px-6 text-base sm:w-auto",
                  ...getPrimaryButtonClasses(theme),
                )}
              >
                <Camera className="size-4" />
                {t("photo.idle.takePhoto")}
              </Button>
            )}

            {canUpload && (
              <Button
                ref={!canCapture ? focusRef : undefined}
                type="button"
                variant={canCapture ? "outline" : "default"}
                onClick={() => uploadInputRef.current?.click()}
                disabled={!conversationId}
                className={cn(
                  "h-12 w-full gap-2 px-6 text-base sm:w-auto",
                  ...(canCapture
                    ? getButtonChromeClasses(theme)
                    : getPrimaryButtonClasses(theme)),
                )}
              >
                <Upload className="size-4" />
                {t("photo.idle.uploadPhoto")}
              </Button>
            )}
          </div>

          <div className="max-w-prose space-y-1">
            <p className="text-sm">{idleHint}</p>
            <p className="text-xs text-muted-foreground">
              {t("photo.idle.sizeHint", {
                limit: formatFileSize(PHOTO_LIMITS.MAX_INPUT_SIZE),
              })}
            </p>
            {errorMessage && <ErrorMessage message={errorMessage} />}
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
          {t("photo.state.requesting")}
        </div>
      )}

      {state === "processing" && (
        <div
          ref={statusRef}
          tabIndex={-1}
          className="flex min-h-11 items-center gap-2 rounded-xl border p-4 text-sm focus:outline-none"
        >
          <span className="size-2 animate-pulse rounded-full bg-foreground motion-reduce:animate-none" />
          {t("photo.state.processing")}
        </div>
      )}

      {state === "permission-error" && (
        <div className="space-y-3 rounded-xl border p-4">
          {errorMessage && <ErrorMessage message={errorMessage} />}

          <div className="flex flex-wrap gap-2">
            {cameraSupported && cameraErrorCode !== "notFound" && (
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
                {t("photo.camera.retry")}
              </Button>
            )}

            {canCapture && (
              <Button
                ref={
                  !(cameraSupported && cameraErrorCode !== "notFound")
                    ? focusRef
                    : undefined
                }
                type="button"
                variant="outline"
                onClick={() => cameraInputRef.current?.click()}
                className={cn(
                  "min-h-11 gap-2",
                  ...getButtonChromeClasses(theme),
                )}
              >
                <Camera className="size-4" />
                {t("photo.camera.captureWithCamera")}
              </Button>
            )}

            {canUpload && (
              <Button
                ref={!canCapture ? focusRef : undefined}
                type="button"
                variant="outline"
                onClick={() => uploadInputRef.current?.click()}
                className={cn(
                  "min-h-11 gap-2",
                  ...getButtonChromeClasses(theme),
                )}
              >
                <Upload className="size-4" />
                {t("photo.idle.uploadPhoto")}
              </Button>
            )}
          </div>
        </div>
      )}

      {state === "submitted" && (
        <div className="flex items-center gap-2 rounded-xl border p-4 text-sm">
          <Check className="size-4" />
          {t("photo.submitted")}
        </div>
      )}

      {cameraOverlay}
      {reviewOverlay}

      {canUpload && (
        <input
          ref={uploadInputRef}
          type="file"
          accept={PHOTO_ACCEPT_ATTRIBUTE}
          className="hidden"
          onChange={(event) => void handleFileSelection(event, "upload")}
        />
      )}
      {canCapture && (
        <input
          ref={cameraInputRef}
          type="file"
          accept={PHOTO_ACCEPT_ATTRIBUTE}
          capture={getPhotoCaptureAttribute(cameraSetting)}
          className="hidden"
          onChange={(event) => void handleFileSelection(event, "native-camera")}
        />
      )}
    </div>
  );
}

function ErrorMessage({ message }: { message: string }) {
  return (
    <p role="alert" className="text-sm text-destructive-strong">
      {message}
    </p>
  );
}
