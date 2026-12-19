import {
  PHOTO_LIMITS,
  PHOTO_MIME_TYPE_HEIC,
  PHOTO_MIME_TYPE_HEIF,
  PHOTO_MIME_TYPE_JPEG,
  type PhotoCamera,
  type PhotoSource,
  getPhotoFileExtension,
  isAllowedPhotoInputMimeType,
  isHeicOrHeifMimeType,
  normalizePhotoMimeType,
} from "@convoform/db/src/schema";

export type PhotoInputValidationErrorCode = "unsupported" | "tooLarge";

export type PhotoInputValidationResult =
  | { isValid: true; mimeType: string }
  | {
      isValid: false;
      code: PhotoInputValidationErrorCode;
      sizeBytes?: number;
      mimeType?: string;
    };

export type DecodedPhotoImage = {
  source: CanvasImageSource;
  width: number;
  height: number;
  close?: () => void;
};

export type PhotoCanvasContextLike = {
  fillStyle: string | CanvasGradient | CanvasPattern;
  fillRect: (x: number, y: number, width: number, height: number) => void;
  drawImage: (
    image: CanvasImageSource,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
  ) => void;
};

export type PhotoCanvasLike = {
  width: number;
  height: number;
  getContext: (contextId: "2d") => PhotoCanvasContextLike | null;
  toBlob: (
    callback: (blob: Blob | null) => void,
    type?: string,
    quality?: number,
  ) => void;
};

export type PhotoProcessDeps = {
  decode?: (file: Blob) => Promise<DecodedPhotoImage>;
  createCanvas?: () => PhotoCanvasLike;
  maxEdge?: number;
  jpegQuality?: number;
};

export type PhotoProcessResult =
  | {
      ok: true;
      blob: Blob;
      mimeType: string;
      width?: number;
      height?: number;
      passthrough: boolean;
    }
  | {
      ok: false;
      code: "unsupported" | "tooLarge" | "unreadable";
      sizeBytes?: number;
      limitBytes?: number;
    };

const EXTENSION_MIME_TYPES: Record<string, string> = {
  jpg: PHOTO_MIME_TYPE_JPEG,
  jpeg: PHOTO_MIME_TYPE_JPEG,
  png: "image/png",
  webp: "image/webp",
  heic: PHOTO_MIME_TYPE_HEIC,
  heif: PHOTO_MIME_TYPE_HEIF,
};

const MIME_TYPE_ALIASES: Record<string, string> = {
  "image/jpg": PHOTO_MIME_TYPE_JPEG,
  "image/heic-sequence": PHOTO_MIME_TYPE_HEIC,
  "image/heif-sequence": PHOTO_MIME_TYPE_HEIF,
};

/** Normalize MIME aliases and sequence types to the stored base types. */
export function normalizePhotoInputMimeType(
  mimeType: string | null | undefined,
) {
  const normalized = normalizePhotoMimeType(mimeType);
  return MIME_TYPE_ALIASES[normalized] ?? normalized;
}

/** Resolve the declared MIME type, falling back to the file extension. */
export function getPhotoInputMimeType(
  file: Pick<File, "type" | "name">,
): string {
  const normalized = normalizePhotoInputMimeType(file.type);
  if (normalized) {
    return normalized;
  }

  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  return EXTENSION_MIME_TYPES[extension] ?? "";
}

export function isPhotoHeicOrHeif(file: Pick<File, "type" | "name">): boolean {
  if (isHeicOrHeifMimeType(getPhotoInputMimeType(file))) {
    return true;
  }

  const name = file.name.toLowerCase();
  return name.endsWith(".heic") || name.endsWith(".heif");
}

export function getHeicFallbackMimeType(
  file: Pick<File, "type" | "name">,
): typeof PHOTO_MIME_TYPE_HEIC | typeof PHOTO_MIME_TYPE_HEIF {
  const mimeType = getPhotoInputMimeType(file);
  if (
    mimeType === PHOTO_MIME_TYPE_HEIF ||
    mimeType.includes("heif") ||
    file.name.toLowerCase().endsWith(".heif")
  ) {
    return PHOTO_MIME_TYPE_HEIF;
  }

  return PHOTO_MIME_TYPE_HEIC;
}

export function validatePhotoInputFile(
  file: Pick<File, "type" | "name" | "size">,
): PhotoInputValidationResult {
  const mimeType = getPhotoInputMimeType(file);

  if (!mimeType || !isAllowedPhotoInputMimeType(mimeType)) {
    return { isValid: false, code: "unsupported", mimeType };
  }

  if (file.size > PHOTO_LIMITS.MAX_INPUT_SIZE) {
    return {
      isValid: false,
      code: "tooLarge",
      sizeBytes: file.size,
      mimeType,
    };
  }

  return { isValid: true, mimeType };
}

/** Scale the longest edge down to `maxEdge`, never upscaling. */
export function getPhotoOutputDimensions(
  width: number,
  height: number,
  maxEdge: number = PHOTO_LIMITS.MAX_EDGE_PX,
) {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0 ||
    maxEdge <= 0
  ) {
    return null;
  }

  const longest = Math.max(width, height);
  if (longest <= maxEdge) {
    return { width: Math.round(width), height: Math.round(height) };
  }

  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function getPhotoSourceActions(source: PhotoSource) {
  return {
    canCapture: source === "both" || source === "camera",
    canUpload: source === "both" || source === "upload",
  };
}

export function isMobileOrTouchDevice(device?: {
  userAgent?: string;
  maxTouchPoints?: number;
  coarsePointer?: boolean;
}): boolean {
  if (device) {
    if (
      device.userAgent &&
      /Android|iPhone|iPad|iPod|Mobile/i.test(device.userAgent)
    ) {
      return true;
    }
    if ((device.maxTouchPoints ?? 0) > 0) {
      return true;
    }
    return device.coarsePointer === true;
  }

  if (typeof navigator === "undefined") {
    return false;
  }

  if (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent ?? "")) {
    return true;
  }

  if ((navigator.maxTouchPoints ?? 0) > 0) {
    return true;
  }

  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches
  );
}

/**
 * The native capture input still opens a gallery picker on desktop browsers.
 * Only expose it for camera-only fields on mobile/touch devices.
 */
export function canUseNativeCameraFallback(
  source: PhotoSource,
  isTouchDevice: boolean,
) {
  return source !== "camera" || isTouchDevice;
}

/**
 * A getUserMedia call must be discarded and its tracks stopped when the
 * component unmounted or another request superseded it.
 */
export function shouldDisposeCameraStream(params: {
  requestId: number;
  activeRequestId: number;
  isMounted: boolean;
}) {
  return !params.isMounted || params.requestId !== params.activeRequestId;
}

export function getPhotoCameraConstraints(camera: PhotoCamera) {
  return {
    video: {
      facingMode: camera === "choice" ? "user" : camera,
      width: { ideal: PHOTO_LIMITS.MAX_EDGE_PX },
      height: { ideal: PHOTO_LIMITS.MAX_EDGE_PX },
    },
    audio: false,
  } satisfies MediaStreamConstraints;
}

/** `capture` attribute for the native camera input fallback. */
export function getPhotoCaptureAttribute(camera: PhotoCamera) {
  return camera === "user" ? "user" : "environment";
}

/**
 * Decode with EXIF orientation applied. `imageOrientation: "from-image"` makes
 * the browser rotate the bitmap before we draw it, so the canvas output has
 * the right orientation.
 */
export async function decodeWithImageBitmap(
  file: Blob,
  createBitmap?: (
    file: Blob,
    options?: ImageBitmapOptions,
  ) => Promise<ImageBitmap>,
): Promise<DecodedPhotoImage> {
  const decode = createBitmap ?? globalThis.createImageBitmap?.bind(globalThis);

  if (!decode) {
    throw new Error("createImageBitmap is not available");
  }

  const bitmap = await decode(file, {
    imageOrientation: "from-image",
  } as ImageBitmapOptions);

  return {
    source: bitmap,
    width: bitmap.width,
    height: bitmap.height,
    close: () => bitmap.close(),
  };
}

export function loadHtmlImage(file: Blob): Promise<DecodedPhotoImage> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve({
        source: image,
        width: image.naturalWidth || image.width,
        height: image.naturalHeight || image.height,
      });
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not decode image"));
    };

    image.src = url;
  });
}

async function decodePhotoFile(file: Blob): Promise<DecodedPhotoImage> {
  try {
    if (typeof createImageBitmap === "function") {
      return await decodeWithImageBitmap(file);
    }
  } catch {
    // Some browsers cannot decode HEIC or unusual files with
    // createImageBitmap; the <img> element may still decode it.
  }

  return loadHtmlImage(file);
}

function createDefaultCanvas(): PhotoCanvasLike {
  return document.createElement("canvas") as unknown as PhotoCanvasLike;
}

/**
 * Draw a decoded image onto a white canvas (dropping EXIF metadata, including
 * GPS) and export it as JPEG.
 */
export async function renderDecodedPhotoToJpeg(
  decoded: DecodedPhotoImage,
  options: {
    createCanvas?: () => PhotoCanvasLike;
    maxEdge?: number;
    jpegQuality?: number;
  } = {},
) {
  const dimensions = getPhotoOutputDimensions(
    decoded.width,
    decoded.height,
    options.maxEdge ?? PHOTO_LIMITS.MAX_EDGE_PX,
  );

  if (!dimensions) {
    throw new Error("Invalid photo dimensions");
  }

  const canvas = (options.createCanvas ?? createDefaultCanvas)();
  canvas.width = dimensions.width;
  canvas.height = dimensions.height;

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Could not get a 2D canvas context");
  }

  // Transparency is flattened onto white before the JPEG export.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, dimensions.width, dimensions.height);
  context.drawImage(decoded.source, 0, 0, dimensions.width, dimensions.height);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(
      resolve,
      PHOTO_MIME_TYPE_JPEG,
      options.jpegQuality ?? PHOTO_LIMITS.JPEG_QUALITY,
    );
  });

  if (!blob) {
    throw new Error("Could not export JPEG");
  }

  return { blob, width: dimensions.width, height: dimensions.height };
}

/**
 * Browser-side photo pipeline: validate, decode with orientation, resize to at
 * most 2048 px, flatten transparency and export JPEG at 0.85.
 *
 * HEIC/HEIF originals that cannot be decoded are passed through unchanged when
 * they fit the server upload limit.
 */
export async function processPhotoFile(
  file: File,
  deps: PhotoProcessDeps = {},
): Promise<PhotoProcessResult> {
  const validation = validatePhotoInputFile(file);
  if (!validation.isValid) {
    return {
      ok: false,
      code: validation.code,
      sizeBytes: validation.sizeBytes,
      limitBytes:
        validation.code === "tooLarge"
          ? PHOTO_LIMITS.MAX_INPUT_SIZE
          : undefined,
    };
  }

  const decode = deps.decode ?? decodePhotoFile;
  let decoded: DecodedPhotoImage | null = null;

  try {
    decoded = await decode(file);
  } catch {
    if (isPhotoHeicOrHeif(file) && file.size <= PHOTO_LIMITS.MAX_UPLOAD_SIZE) {
      const mimeType = getHeicFallbackMimeType(file);
      const blob =
        normalizePhotoMimeType(file.type) === mimeType
          ? file
          : new Blob([file], { type: mimeType });
      return {
        ok: true,
        blob,
        mimeType,
        passthrough: true,
      };
    }

    return { ok: false, code: "unreadable" };
  }

  try {
    const rendered = await renderDecodedPhotoToJpeg(decoded, {
      createCanvas: deps.createCanvas,
      maxEdge: deps.maxEdge,
      jpegQuality: deps.jpegQuality,
    });

    if (rendered.blob.size > PHOTO_LIMITS.MAX_UPLOAD_SIZE) {
      return {
        ok: false,
        code: "tooLarge",
        sizeBytes: rendered.blob.size,
        limitBytes: PHOTO_LIMITS.MAX_UPLOAD_SIZE,
      };
    }

    return {
      ok: true,
      blob: rendered.blob,
      mimeType: PHOTO_MIME_TYPE_JPEG,
      width: rendered.width,
      height: rendered.height,
      passthrough: false,
    };
  } catch {
    return { ok: false, code: "unreadable" };
  } finally {
    decoded.close?.();
  }
}

/** Capture the current camera frame as a resized, white-backed JPEG. */
export async function captureVideoFrameAsJpeg(
  video: Pick<HTMLVideoElement, "videoWidth" | "videoHeight"> &
    CanvasImageSource,
  options: {
    createCanvas?: () => PhotoCanvasLike;
    maxEdge?: number;
    jpegQuality?: number;
  } = {},
) {
  return renderDecodedPhotoToJpeg(
    {
      source: video,
      width: video.videoWidth,
      height: video.videoHeight,
    },
    options,
  );
}

/** Sensible extension for a captured or uploaded blob. */
export function getPhotoBlobExtension(blob: Blob) {
  return getPhotoFileExtension(blob.type);
}
