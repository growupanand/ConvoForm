import { describe, expect, it } from "bun:test";
import { PHOTO_LIMITS } from "@convoform/db/src/schema";
import { releaseMediaStream } from "./mediaHooks";
import {
  type PhotoCanvasLike,
  canUseNativeCameraFallback,
  captureVideoFrameAsJpeg,
  decodeWithImageBitmap,
  getHeicFallbackMimeType,
  getPhotoCameraConstraints,
  getPhotoCaptureAttribute,
  getPhotoInputMimeType,
  getPhotoOutputDimensions,
  getPhotoSourceActions,
  isMobileOrTouchDevice,
  isPhotoHeicOrHeif,
  normalizePhotoInputMimeType,
  processPhotoFile,
  renderDecodedPhotoToJpeg,
  shouldDisposeCameraStream,
  validatePhotoInputFile,
} from "./photoHelpers";

function makeFile(
  name: string,
  type: string,
  size: number,
): Pick<File, "name" | "type" | "size"> {
  return { name, type, size };
}

describe("photo input validation", () => {
  it("accepts JPEG, PNG, WebP, HEIC and HEIF", () => {
    for (const type of [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/heic",
      "image/heif",
    ]) {
      const result = validatePhotoInputFile(makeFile("photo", type, 1024));
      expect(result.isValid).toBe(true);
    }
  });

  it("falls back to the extension when the browser reports no type", () => {
    expect(getPhotoInputMimeType(makeFile("photo.heic", "", 1024))).toBe(
      "image/heic",
    );
    expect(
      validatePhotoInputFile(makeFile("photo.png", "", 1024)).isValid,
    ).toBe(true);
  });

  it("normalizes image/jpg and HEIC/HEIF sequence MIME types", () => {
    expect(normalizePhotoInputMimeType("image/jpg")).toBe("image/jpeg");
    expect(
      getPhotoInputMimeType(makeFile("photo.jpg", "image/jpg", 1024)),
    ).toBe("image/jpeg");
    expect(
      validatePhotoInputFile(makeFile("photo.jpg", "image/jpg", 1024)),
    ).toEqual({ isValid: true, mimeType: "image/jpeg" });

    expect(
      getPhotoInputMimeType(
        makeFile("photo.heic", "image/heic-sequence", 1024),
      ),
    ).toBe("image/heic");
    expect(
      validatePhotoInputFile(
        makeFile("photo.heic", "image/heic-sequence", 1024),
      ),
    ).toEqual({ isValid: true, mimeType: "image/heic" });

    expect(
      getPhotoInputMimeType(
        makeFile("photo.heif", "image/heif-sequence", 1024),
      ),
    ).toBe("image/heif");
    expect(
      validatePhotoInputFile(
        makeFile("photo.heif", "image/heif-sequence", 1024),
      ),
    ).toEqual({ isValid: true, mimeType: "image/heif" });
  });

  it("rejects unsupported types", () => {
    for (const type of ["image/gif", "image/svg+xml", "application/pdf"]) {
      const result = validatePhotoInputFile(makeFile("photo", type, 1024));
      expect(result).toMatchObject({ isValid: false, code: "unsupported" });
    }
  });

  it("rejects files above the input limit", () => {
    const result = validatePhotoInputFile(
      makeFile("photo.jpg", "image/jpeg", PHOTO_LIMITS.MAX_INPUT_SIZE + 1),
    );

    expect(result).toMatchObject({
      isValid: false,
      code: "tooLarge",
      sizeBytes: PHOTO_LIMITS.MAX_INPUT_SIZE + 1,
    });
    expect(
      processPhotoFile(
        makeFile(
          "photo.jpg",
          "image/jpeg",
          PHOTO_LIMITS.MAX_INPUT_SIZE + 1,
        ) as File,
      ),
    ).resolves.toMatchObject({
      ok: false,
      code: "tooLarge",
      sizeBytes: PHOTO_LIMITS.MAX_INPUT_SIZE + 1,
      limitBytes: PHOTO_LIMITS.MAX_INPUT_SIZE,
    });
  });

  it("detects HEIC/HEIF by mime or extension", () => {
    expect(isPhotoHeicOrHeif(makeFile("a.heic", "image/heic", 1))).toBe(true);
    expect(isPhotoHeicOrHeif(makeFile("a.HEIF", "", 1))).toBe(true);
    expect(isPhotoHeicOrHeif(makeFile("a.jpg", "image/jpeg", 1))).toBe(false);
    expect(getHeicFallbackMimeType(makeFile("a.heif", "", 1))).toBe(
      "image/heif",
    );
    expect(getHeicFallbackMimeType(makeFile("a.heic", "image/heic", 1))).toBe(
      "image/heic",
    );
  });
});

describe("photo resizing and orientation", () => {
  it("scales the longest edge down to at most 2048 px", () => {
    expect(getPhotoOutputDimensions(4000, 3000)).toEqual({
      width: 2048,
      height: 1536,
    });
    expect(getPhotoOutputDimensions(3024, 4032)).toEqual({
      width: 1536,
      height: 2048,
    });
    expect(getPhotoOutputDimensions(3000, 3000)).toEqual({
      width: 2048,
      height: 2048,
    });
  });

  it("never upscales smaller images", () => {
    expect(getPhotoOutputDimensions(640, 480)).toEqual({
      width: 640,
      height: 480,
    });
  });

  it("returns null for invalid dimensions", () => {
    expect(getPhotoOutputDimensions(0, 480)).toBeNull();
    expect(getPhotoOutputDimensions(640, 0)).toBeNull();
    expect(getPhotoOutputDimensions(Number.NaN, 480)).toBeNull();
  });

  it("decodes with EXIF orientation applied", async () => {
    let options: ImageBitmapOptions | undefined;
    const bitmap = {
      width: 4032,
      height: 3024,
      close: () => undefined,
    } as unknown as ImageBitmap;

    const decoded = await decodeWithImageBitmap(
      new Blob(["image"], { type: "image/jpeg" }),
      async (_file, receivedOptions) => {
        options = receivedOptions;
        return bitmap;
      },
    );

    expect(options).toEqual({ imageOrientation: "from-image" });
    expect(decoded.width).toBe(4032);
    expect(decoded.height).toBe(3024);
    decoded.close?.();
  });
});

describe("photo rendering", () => {
  function createFakeCanvas(outputBlob?: Blob) {
    let drawArgs: unknown[] | undefined;
    let fillArgs: unknown[] | undefined;
    const context = {
      fillStyle: "",
      fillRect: (...args: unknown[]) => {
        fillArgs = args;
      },
      drawImage: (...args: unknown[]) => {
        drawArgs = args;
      },
    };
    let width = 0;
    let height = 0;
    let toBlobType: string | undefined;
    let toBlobQuality: number | undefined;

    const canvas: PhotoCanvasLike = {
      get width() {
        return width;
      },
      set width(value: number) {
        width = value;
      },
      get height() {
        return height;
      },
      set height(value: number) {
        height = value;
      },
      getContext: () => context as never,
      toBlob: (callback, type, quality) => {
        toBlobType = type;
        toBlobQuality = quality;
        callback(
          outputBlob ?? new Blob(["jpeg"], { type: type ?? "image/jpeg" }),
        );
      },
    };

    return {
      canvas,
      context,
      getDrawArgs: () => drawArgs,
      getFillArgs: () => fillArgs,
      getToBlobType: () => toBlobType,
      getToBlobQuality: () => toBlobQuality,
    };
  }

  it("resizes, flattens onto white, and exports JPEG at 0.85", async () => {
    const fake = createFakeCanvas();
    const source = {
      width: 4000,
      height: 3000,
    } as unknown as CanvasImageSource;

    const result = await renderDecodedPhotoToJpeg(
      { source, width: 4000, height: 3000 },
      { createCanvas: () => fake.canvas },
    );

    expect(fake.getFillArgs()).toEqual([0, 0, 2048, 1536]);
    expect(fake.getDrawArgs()).toEqual([source, 0, 0, 2048, 1536]);
    expect(fake.getToBlobType()).toBe("image/jpeg");
    expect(fake.getToBlobQuality()).toBe(0.85);
    expect(result.width).toBe(2048);
    expect(result.height).toBe(1536);
    expect(result.blob.type).toBe("image/jpeg");
  });

  it("processes a normal photo into a compressed JPEG", async () => {
    const fake = createFakeCanvas();
    const source = { width: 1000, height: 800 } as unknown as CanvasImageSource;

    const result = await processPhotoFile(
      new File([new Uint8Array([1, 2, 3])], "photo.png", {
        type: "image/png",
      }),
      {
        decode: async () => ({ source, width: 1000, height: 800 }),
        createCanvas: () => fake.canvas,
      },
    );

    expect(result).toMatchObject({
      ok: true,
      mimeType: "image/jpeg",
      width: 1000,
      height: 800,
      passthrough: false,
    });
  });

  it("passes through a HEIC original when decoding fails and it fits", async () => {
    const file = new File([new Uint8Array([1, 2, 3])], "photo.heic", {
      type: "image/heic",
    });

    const result = await processPhotoFile(file, {
      decode: async () => {
        throw new Error("cannot decode HEIC");
      },
    });

    expect(result).toMatchObject({
      ok: true,
      mimeType: "image/heic",
      passthrough: true,
    });
    if (result.ok) {
      expect(result.blob.type).toBe("image/heic");
    }
  });

  it("normalizes HEIC/HEIF sequence passthrough uploads to base types", async () => {
    for (const [type, expected] of [
      ["image/heic-sequence", "image/heic"],
      ["image/heif-sequence", "image/heif"],
    ] as const) {
      const file = new File([new Uint8Array([1, 2, 3])], "photo.heic", {
        type,
      });

      const result = await processPhotoFile(file, {
        decode: async () => {
          throw new Error("cannot decode HEIC");
        },
      });

      expect(result).toMatchObject({
        ok: true,
        mimeType: expected,
        passthrough: true,
      });
      if (result.ok) {
        expect(result.blob.type).toBe(expected);
      }
    }
  });

  it("reports the 10 MB upload limit when compressed JPEG is still too large", async () => {
    const oversizedBlob = new Blob(
      [new Uint8Array(PHOTO_LIMITS.MAX_UPLOAD_SIZE + 1)],
      { type: "image/jpeg" },
    );
    const fake = createFakeCanvas(oversizedBlob);
    const source = {
      width: 1000,
      height: 800,
    } as unknown as CanvasImageSource;

    const result = await processPhotoFile(
      new File([new Uint8Array([1])], "photo.png", { type: "image/png" }),
      {
        decode: async () => ({ source, width: 1000, height: 800 }),
        createCanvas: () => fake.canvas,
      },
    );

    expect(result).toEqual({
      ok: false,
      code: "tooLarge",
      sizeBytes: PHOTO_LIMITS.MAX_UPLOAD_SIZE + 1,
      limitBytes: PHOTO_LIMITS.MAX_UPLOAD_SIZE,
    });
  });

  it("rejects a HEIC original that is too large to pass through", async () => {
    const file = {
      name: "photo.heic",
      type: "image/heic",
      size: PHOTO_LIMITS.MAX_UPLOAD_SIZE + 1,
    } as File;

    const result = await processPhotoFile(file, {
      decode: async () => {
        throw new Error("cannot decode HEIC");
      },
    });

    expect(result).toEqual({ ok: false, code: "unreadable" });
  });

  it("rejects unsupported and oversized files before decoding", async () => {
    let decoded = false;

    const unsupported = await processPhotoFile(
      new File([new Uint8Array([1])], "photo.gif", { type: "image/gif" }),
      {
        decode: async () => {
          decoded = true;
          throw new Error("should not decode");
        },
      },
    );
    expect(unsupported).toEqual({ ok: false, code: "unsupported" });

    const oversized = await processPhotoFile({
      name: "big.jpg",
      type: "image/jpeg",
      size: PHOTO_LIMITS.MAX_INPUT_SIZE + 1,
    } as File);
    expect(oversized).toMatchObject({
      ok: false,
      code: "tooLarge",
      limitBytes: PHOTO_LIMITS.MAX_INPUT_SIZE,
    });

    expect(decoded).toBe(false);
  });

  it("captures a video frame at the configured dimensions", async () => {
    const fake = createFakeCanvas();
    const video = {
      videoWidth: 1920,
      videoHeight: 1080,
    } as unknown as HTMLVideoElement & CanvasImageSource;

    const result = await captureVideoFrameAsJpeg(video, {
      createCanvas: () => fake.canvas,
    });

    expect(result.width).toBe(1920);
    expect(result.height).toBe(1080);
    expect(fake.getFillArgs()).toEqual([0, 0, 1920, 1080]);
  });
});

describe("photo source modes and camera constraints", () => {
  it("shows only the actions allowed by the configured source", () => {
    expect(getPhotoSourceActions("both")).toEqual({
      canCapture: true,
      canUpload: true,
    });
    expect(getPhotoSourceActions("camera")).toEqual({
      canCapture: true,
      canUpload: false,
    });
    expect(getPhotoSourceActions("upload")).toEqual({
      canCapture: false,
      canUpload: true,
    });
  });

  it("maps camera facing to getUserMedia constraints", () => {
    expect(getPhotoCameraConstraints("choice").video).toMatchObject({
      facingMode: "user",
      width: { ideal: 2048 },
      height: { ideal: 2048 },
    });
    expect(getPhotoCameraConstraints("environment")).toEqual({
      video: {
        facingMode: "environment",
        width: { ideal: 2048 },
        height: { ideal: 2048 },
      },
      audio: false,
    });
  });

  it("maps the native capture attribute", () => {
    expect(getPhotoCaptureAttribute("user")).toBe("user");
    expect(getPhotoCaptureAttribute("environment")).toBe("environment");
    expect(getPhotoCaptureAttribute("choice")).toBe("environment");
  });

  it("detects mobile/touch devices for the native camera fallback", () => {
    expect(
      isMobileOrTouchDevice({
        userAgent:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile",
        maxTouchPoints: 0,
        coarsePointer: false,
      }),
    ).toBe(true);
    expect(
      isMobileOrTouchDevice({
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)",
        maxTouchPoints: 0,
        coarsePointer: false,
      }),
    ).toBe(false);
    expect(
      isMobileOrTouchDevice({
        userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        maxTouchPoints: 5,
        coarsePointer: false,
      }),
    ).toBe(true);
    expect(
      isMobileOrTouchDevice({
        userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        maxTouchPoints: 0,
        coarsePointer: true,
      }),
    ).toBe(true);
  });

  it("only exposes the native capture fallback on desktop in mixed mode", () => {
    expect(canUseNativeCameraFallback("camera", false)).toBe(false);
    expect(canUseNativeCameraFallback("camera", true)).toBe(true);
    expect(canUseNativeCameraFallback("both", false)).toBe(true);
    expect(canUseNativeCameraFallback("upload", false)).toBe(true);
  });

  it("disposes late camera streams after unmount or supersession", () => {
    expect(
      shouldDisposeCameraStream({
        requestId: 1,
        activeRequestId: 1,
        isMounted: true,
      }),
    ).toBe(false);
    expect(
      shouldDisposeCameraStream({
        requestId: 1,
        activeRequestId: 1,
        isMounted: false,
      }),
    ).toBe(true);
    expect(
      shouldDisposeCameraStream({
        requestId: 1,
        activeRequestId: 2,
        isMounted: true,
      }),
    ).toBe(true);
  });

  it("stops every track on a released media stream", () => {
    let stoppedTracks = 0;
    const stream = {
      getTracks: () => [
        {
          stop: () => {
            stoppedTracks += 1;
          },
        },
        {
          stop: () => {
            stoppedTracks += 1;
          },
        },
      ],
    } as unknown as MediaStream;

    releaseMediaStream(stream);

    expect(stoppedTracks).toBe(2);
  });
});
