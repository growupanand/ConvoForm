export type MediaStorageErrorCode =
  | "tooLargeForStorage"
  | "storageUnreachable"
  | "uploadFailed";

export class MediaUploadCancelledError extends Error {
  constructor() {
    super("Upload cancelled");
    this.name = "MediaUploadCancelledError";
  }
}

export class MediaStorageError extends Error {
  code: MediaStorageErrorCode;

  constructor(code: MediaStorageErrorCode, message: string) {
    super(message);
    this.name = "MediaStorageError";
    this.code = code;
  }
}

export type MediaUploadErrorMessages = {
  tooLarge: string;
  uploadFailed: string;
  storageUnreachable: string;
  logLabel: string;
};

const DEFAULT_MESSAGES: MediaUploadErrorMessages = {
  tooLarge: "This file is too large for storage.",
  uploadFailed: "Upload failed. Check your connection and try again.",
  storageUnreachable:
    "Media storage is not reachable. Check your connection and try again.",
  logLabel: "Media upload request failed",
};

export function uploadBlobWithProgress(options: {
  url: string;
  headers: Record<string, string>;
  blob: Blob;
  onProgress: (percent: number) => void;
  onRequestCreated: (abort: () => void) => void;
  messages?: Partial<MediaUploadErrorMessages>;
}) {
  const messages = { ...DEFAULT_MESSAGES, ...options.messages };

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
        new MediaStorageError(
          xhr.status === 413 ? "tooLargeForStorage" : "uploadFailed",
          xhr.status === 413 ? messages.tooLarge : messages.uploadFailed,
        ),
      );
    };

    xhr.onerror = () => {
      console.error(messages.logLabel, {
        status: xhr.status,
        statusText: xhr.statusText,
        url: options.url.split("?")[0],
      });
      reject(
        new MediaStorageError(
          "storageUnreachable",
          messages.storageUnreachable,
        ),
      );
    };

    xhr.onabort = () => reject(new MediaUploadCancelledError());

    xhr.send(options.blob);
  });
}
