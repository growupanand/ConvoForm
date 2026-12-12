import { formatFileSize } from "@convoform/common";
import {
  VIDEO_LIMITS,
  type VideoCamera,
  type VideoInputConfigSchema,
  type VideoQuality,
  getVideoFileExtension,
  isAllowedVideoMimeType,
  normalizeVideoMimeType,
} from "@convoform/db/src/schema";

export const VIDEO_MIME_CANDIDATES = [
  "video/mp4;codecs=avc1,mp4a.40.2",
  "video/mp4",
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
] as const;

/**
 * MP4/H.264 is preferred because it plays in the widest range of browsers,
 * including older Safari versions. WebM is the Chrome/Firefox fallback.
 */
export function pickSupportedVideoMimeType(
  isTypeSupported: (mimeType: string) => boolean,
  candidates: readonly string[] = VIDEO_MIME_CANDIDATES,
) {
  return candidates.find((mimeType) => isTypeSupported(mimeType)) ?? "";
}

export function getRecorderVideoDimensions(quality: VideoQuality) {
  return quality === "hd"
    ? { width: 1280, height: 720 }
    : { width: 854, height: 480 };
}

export function getRecorderConstraints(options: {
  quality: VideoQuality;
  camera: VideoCamera;
}) {
  const { width, height } = getRecorderVideoDimensions(options.quality);

  return {
    video: {
      facingMode: options.camera === "choice" ? "user" : options.camera,
      width: { ideal: width },
      height: { ideal: height },
    },
    audio: true,
  } satisfies MediaStreamConstraints;
}

export function getRecorderOptions(options: {
  quality: VideoQuality;
  mimeType: string;
}) {
  return {
    mimeType: options.mimeType || undefined,
    videoBitsPerSecond: options.quality === "hd" ? 2_000_000 : 1_000_000,
    audioBitsPerSecond: 64_000,
  };
}

export function getVideoSizeSoftStopBytes() {
  return Math.floor(VIDEO_LIMITS.MAX_FILE_SIZE * VIDEO_LIMITS.SOFT_STOP_RATIO);
}

export function hasReachedVideoSizeSoftStop(totalBytes: number) {
  return totalBytes >= getVideoSizeSoftStopBytes();
}

export function clampVideoDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return 0;
  }
  return Math.max(0, Math.floor(seconds));
}

export function formatRemainingTime(remainingSeconds: number) {
  const safeSeconds = clampVideoDuration(remainingSeconds);
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

type VideoFileValidationResult =
  | { isValid: true; durationSeconds: number }
  | { isValid: false; message: string };

/**
 * Validate a file picked from the native camera/gallery. Duration cannot be
 * known without reading the file metadata, so callers await this.
 */
export async function validateVideoFile(
  file: File,
  config: VideoInputConfigSchema,
): Promise<VideoFileValidationResult> {
  const mimeType = normalizeVideoMimeType(file.type);
  const extension = `.${file.name.split(".").pop()?.toLowerCase() ?? ""}`;
  const extensionAllowed = [".mp4", ".webm", ".mov"].includes(extension);

  if (
    (mimeType && !isAllowedVideoMimeType(mimeType)) ||
    (!mimeType && !extensionAllowed)
  ) {
    return {
      isValid: false,
      message:
        "That file is not a supported video. Use an MP4, WebM or MOV file.",
    };
  }

  if (file.size > VIDEO_LIMITS.MAX_FILE_SIZE) {
    return {
      isValid: false,
      message: `This video is ${formatFileSize(file.size)}; the limit is ${formatFileSize(VIDEO_LIMITS.MAX_FILE_SIZE)}. Try a shorter clip or record it here instead.`,
    };
  }

  let durationSeconds: number;
  try {
    durationSeconds = await readVideoFileDuration(file);
  } catch {
    return {
      isValid: false,
      message:
        "We could not read that video. Try a different file or record it here instead.",
    };
  }

  if (durationSeconds > config.maxDurationSeconds + 1) {
    return {
      isValid: false,
      message: `This video is ${Math.ceil(durationSeconds)} seconds long; the limit is ${config.maxDurationSeconds} seconds. Try a shorter clip or record it here instead.`,
    };
  }

  return { isValid: true, durationSeconds };
}

export function readVideoFileDuration(file: File | Blob): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;

    const cleanup = () => {
      URL.revokeObjectURL(url);
      video.removeAttribute("src");
      video.load();
    };

    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      cleanup();
      resolve(duration);
    };
    video.onerror = () => {
      cleanup();
      reject(new Error("Could not read video metadata"));
    };

    video.src = url;
  });
}

export function getVideoExtensionForBlob(blob: Blob) {
  return getVideoFileExtension(blob.type);
}

export const VIDEO_POSTER_WIDTH = 480;
export const VIDEO_POSTER_HEIGHT = 270;

/**
 * Center-crop rectangle for a 16:9 poster. Exported so the crop math can be
 * unit tested without a DOM.
 */
export function getVideoPosterCrop(sourceWidth: number, sourceHeight: number) {
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    return null;
  }

  const targetAspect = VIDEO_POSTER_WIDTH / VIDEO_POSTER_HEIGHT;
  const sourceAspect = sourceWidth / sourceHeight;

  if (sourceAspect > targetAspect) {
    const width = sourceHeight * targetAspect;
    return {
      sx: (sourceWidth - width) / 2,
      sy: 0,
      sw: width,
      sh: sourceHeight,
    };
  }

  const height = sourceWidth / targetAspect;
  return {
    sx: 0,
    sy: (sourceHeight - height) / 2,
    sw: sourceWidth,
    sh: height,
  };
}

function waitForMediaEvent(
  target: HTMLVideoElement,
  eventName: "loadeddata" | "seeked",
  timeoutMs: number,
) {
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error(`Timed out waiting for ${eventName}`));
    }, timeoutMs);

    const cleanup = () => {
      target.removeEventListener(eventName, handleEvent);
      target.removeEventListener("error", handleError);
      window.clearTimeout(timer);
    };

    const handleEvent = () => {
      cleanup();
      resolve();
    };

    const handleError = () => {
      cleanup();
      reject(new Error("Could not read video frame"));
    };

    target.addEventListener(eventName, handleEvent, { once: true });
    target.addEventListener("error", handleError, { once: true });
  });
}

/**
 * Generate a small JPEG poster from a local video blob. This runs in the
 * browser before upload, so showing thumbnails later never downloads the video.
 */
export async function generateVideoPoster(blob: Blob): Promise<Blob | null> {
  if (typeof document === "undefined" || blob.size < 1) {
    return null;
  }

  const url = URL.createObjectURL(blob);
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  video.src = url;

  try {
    await waitForMediaEvent(video, "loadeddata", 5000);

    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    const seekTo = Math.min(1, duration / 3);

    try {
      video.currentTime = seekTo > 0 ? seekTo : 0;
      await waitForMediaEvent(video, "seeked", 3000);
    } catch {
      // Some WebM blobs do not expose a seekable duration. The loaded first
      // frame is still a valid poster, so keep going.
    }

    const crop = getVideoPosterCrop(video.videoWidth, video.videoHeight);
    if (!crop) {
      return null;
    }

    const canvas = document.createElement("canvas");
    canvas.width = VIDEO_POSTER_WIDTH;
    canvas.height = VIDEO_POSTER_HEIGHT;
    const context = canvas.getContext("2d");
    if (!context) {
      return null;
    }

    context.drawImage(
      video,
      crop.sx,
      crop.sy,
      crop.sw,
      crop.sh,
      0,
      0,
      VIDEO_POSTER_WIDTH,
      VIDEO_POSTER_HEIGHT,
    );

    return await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", 0.72);
    });
  } catch (error) {
    console.warn("Could not generate a video poster", error);
    return null;
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
