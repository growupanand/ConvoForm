import "server-only";

import { randomUUID } from "node:crypto";
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  PHOTO_LIMITS,
  PHOTO_UPLOAD_URL_EXPIRES_IN_SECONDS,
  getPhotoFileExtension,
  isAllowedPhotoUploadMimeType,
  normalizePhotoMimeType,
} from "@convoform/db/src/schema/formFields/photo";
import {
  VIDEO_LIMITS,
  getThumbnailFileExtension,
  getVideoFileExtension,
  isAllowedThumbnailMimeType,
  isAllowedVideoMimeType,
  normalizeVideoMimeType,
} from "@convoform/db/src/schema/formFields/video";
import { z } from "zod/v4";
import { getR2Client } from "./client";
import { BETA_LIMITS, getR2Config } from "./config";

export const VIDEO_PENDING_PREFIX = "video-pending";
export const VIDEO_FINAL_PREFIX = "videos";
export const PHOTO_PENDING_PREFIX = "photo-pending";
export const PHOTO_FINAL_PREFIX = "photos";

export type VideoUploadUrlInput = {
  organizationId: string;
  formId: string;
  conversationId: string;
  mimeType: string;
  sizeBytes: number;
};

export type VideoUploadUrlResult = {
  key: string;
  url: string;
  headers: Record<string, string>;
  expiresInSeconds: number;
};

export type PhotoUploadUrlInput = {
  organizationId: string;
  formId: string;
  conversationId: string;
  mimeType: string;
  sizeBytes: number;
};

export type PhotoUploadUrlResult = VideoUploadUrlResult;

export type VideoThumbnailUploadUrlInput = {
  organizationId: string;
  formId: string;
  conversationId: string;
  mimeType: string;
  sizeBytes: number;
};

/**
 * File upload input schema
 */
export const fileUploadInputSchema = z.object({
  file: z.object({
    name: z.string().min(1).max(255),
    type: z.enum(BETA_LIMITS.ALLOWED_MIME_TYPES),
    size: z.number().min(1).max(BETA_LIMITS.MAX_FILE_SIZE),
    buffer: z.instanceof(Buffer),
  }),
  organizationId: z.string().min(1),
  formId: z.string().min(1),
  conversationId: z.string().optional(),
});

export type FileUploadInput = z.infer<typeof fileUploadInputSchema>;

/**
 * File upload result
 */
export interface FileUploadResult {
  fileId: string;
  originalName: string;
  storedName: string;
  storedPath: string;
  mimeType: string;
  fileSize: number;
  expiresAt: Date;
}

/**
 * File download input schema
 */
export const fileDownloadInputSchema = z.object({
  storedPath: z.string().min(1),
  expiresInSeconds: z.number().min(1).max(3600).default(900), // Default 15 minutes
});

export type FileDownloadInput = z.infer<typeof fileDownloadInputSchema>;

/**
 * File storage service for handling uploads and downloads
 */
export class FileStorageService {
  // Read on use, not on creation: the API router imports the shared instance,
  // so a server without R2 would otherwise fail on every request.
  private get client() {
    return getR2Client();
  }

  private get config() {
    return getR2Config();
  }

  /**
   * Generate a unique file name to prevent conflicts
   */
  private generateStoredName(
    originalName: string,
    organizationId: string,
    formId: string,
  ): string {
    const timestamp = Date.now();
    const randomSuffix = Math.random().toString(36).substring(2, 8);
    const extension = originalName.split(".").pop()?.toLowerCase() || "";

    return `${organizationId}/${formId}/${timestamp}-${randomSuffix}.${extension}`;
  }

  /**
   * Generate expiry date (30 days from now)
   */
  private generateExpiryDate(): Date {
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + BETA_LIMITS.RETENTION_DAYS);
    return expiryDate;
  }

  /**
   * Validate file type and size
   */
  private validateFile(file: FileUploadInput["file"]): void {
    // Check file size
    if (file.size > BETA_LIMITS.MAX_FILE_SIZE) {
      throw new Error(
        `File size exceeds ${BETA_LIMITS.MAX_FILE_SIZE / (1024 * 1024)}MB limit`,
      );
    }

    // Check MIME type
    if (!BETA_LIMITS.ALLOWED_MIME_TYPES.includes(file.type as any)) {
      throw new Error(
        `File type ${file.type} is not allowed. Allowed types: ${BETA_LIMITS.ALLOWED_MIME_TYPES.join(", ")}`,
      );
    }

    // Check file extension
    const extension = `.${file.name.split(".").pop()?.toLowerCase()}`;
    if (!BETA_LIMITS.ALLOWED_EXTENSIONS.includes(extension as any)) {
      throw new Error(
        `File extension ${extension} is not allowed. Allowed extensions: ${BETA_LIMITS.ALLOWED_EXTENSIONS.join(", ")}`,
      );
    }
  }

  /**
   * Upload a file to R2 storage
   */
  async uploadFile(input: FileUploadInput): Promise<FileUploadResult> {
    const validatedInput = fileUploadInputSchema.parse(input);

    // Validate file
    this.validateFile(validatedInput.file);

    // Generate unique file path
    const storedName = this.generateStoredName(
      validatedInput.file.name,
      validatedInput.organizationId,
      validatedInput.formId,
    );

    const storedPath = `uploads/${storedName}`;
    const fileId = `file_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

    try {
      // Upload to R2
      const command = new PutObjectCommand({
        Bucket: this.config.R2_BUCKET_NAME,
        Key: storedPath,
        Body: validatedInput.file.buffer,
        ContentType: validatedInput.file.type,
        Metadata: {
          originalName: validatedInput.file.name,
          organizationId: validatedInput.organizationId,
          formId: validatedInput.formId,
          conversationId: validatedInput.conversationId || "",
          uploadedAt: new Date().toISOString(),
        },
      });

      await this.client.send(command);

      return {
        fileId,
        originalName: validatedInput.file.name,
        storedName,
        storedPath,
        mimeType: validatedInput.file.type,
        fileSize: validatedInput.file.size,
        expiresAt: this.generateExpiryDate(),
      };
    } catch (error) {
      throw new Error(
        `Failed to upload file: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  }

  /**
   * Generate a signed download URL for a file
   */
  async getDownloadUrl(input: FileDownloadInput): Promise<string> {
    const validatedInput = fileDownloadInputSchema.parse(input);

    try {
      // Check if file exists
      const headCommand = new HeadObjectCommand({
        Bucket: this.config.R2_BUCKET_NAME,
        Key: validatedInput.storedPath,
      });

      await this.client.send(headCommand);

      // Extract filename from the stored path for Content-Disposition header
      const filename = validatedInput.storedPath.split("/").pop() || "download";

      // Generate signed URL with Content-Disposition header to force download
      const getCommand = new GetObjectCommand({
        Bucket: this.config.R2_BUCKET_NAME,
        Key: validatedInput.storedPath,
        ResponseContentDisposition: `attachment; filename="${filename}"`,
      });

      const signedUrl = await getSignedUrl(this.client, getCommand, {
        expiresIn: validatedInput.expiresInSeconds,
      });

      return signedUrl;
    } catch (error) {
      throw new Error(
        `Failed to generate download URL: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  }

  /**
   * Build the prefix every pending video key for a conversation must use.
   * `completeUpload` derives this server-side and never trusts client input.
   */
  getVideoPendingPrefix(input: {
    organizationId: string;
    formId: string;
    conversationId: string;
  }) {
    return `${VIDEO_PENDING_PREFIX}/${input.organizationId}/${input.formId}/${input.conversationId}`;
  }

  /** Deterministic final key for a pending video key. */
  getFinalVideoKey(pendingKey: string) {
    return pendingKey.replace(
      new RegExp(`^${VIDEO_PENDING_PREFIX}/`),
      `${VIDEO_FINAL_PREFIX}/`,
    );
  }

  /**
   * Build the prefix every pending photo key for a conversation must use.
   * `completeUpload` derives this server-side and never trusts client input.
   */
  getPhotoPendingPrefix(input: {
    organizationId: string;
    formId: string;
    conversationId: string;
  }) {
    return `${PHOTO_PENDING_PREFIX}/${input.organizationId}/${input.formId}/${input.conversationId}`;
  }

  /** Deterministic final key for a pending photo key. */
  getFinalPhotoKey(pendingKey: string) {
    return pendingKey.replace(
      new RegExp(`^${PHOTO_PENDING_PREFIX}/`),
      `${PHOTO_FINAL_PREFIX}/`,
    );
  }

  /**
   * Create a presigned PUT for a direct browser-to-R2 video upload.
   *
   * Content-Type and Content-Length are signed, so the browser must send the
   * same values. Size is re-checked after the upload with HeadObject because
   * R2 does not support presigned POST size policies.
   */
  async createVideoUploadUrl(
    input: VideoUploadUrlInput,
  ): Promise<VideoUploadUrlResult> {
    if (!isAllowedVideoMimeType(input.mimeType)) {
      throw new Error("Unsupported video type");
    }

    if (
      !Number.isInteger(input.sizeBytes) ||
      input.sizeBytes < 1 ||
      input.sizeBytes > VIDEO_LIMITS.MAX_FILE_SIZE
    ) {
      throw new Error("Video size is outside the allowed limit");
    }

    const mimeType = normalizeVideoMimeType(input.mimeType);
    const prefix = this.getVideoPendingPrefix(input);
    const extension = getVideoFileExtension(mimeType);
    const key = `${prefix}/${randomUUID().replaceAll("-", "")}.${extension}`;

    const command = new PutObjectCommand({
      Bucket: this.config.R2_BUCKET_NAME,
      Key: key,
      ContentType: mimeType,
      ContentLength: input.sizeBytes,
    });

    const url = await getSignedUrl(this.client, command, {
      expiresIn: VIDEO_LIMITS.UPLOAD_URL_EXPIRES_IN_SECONDS,
    });

    return {
      key,
      url,
      headers: { "Content-Type": mimeType },
      expiresInSeconds: VIDEO_LIMITS.UPLOAD_URL_EXPIRES_IN_SECONDS,
    };
  }

  /**
   * Presigned PUT for a small poster image. The browser generates this from
   * the local recording, so the video itself is never downloaded again.
   */
  async createVideoThumbnailUploadUrl(
    input: VideoThumbnailUploadUrlInput,
  ): Promise<VideoUploadUrlResult> {
    if (!isAllowedThumbnailMimeType(input.mimeType)) {
      throw new Error("Unsupported thumbnail type");
    }

    if (
      !Number.isInteger(input.sizeBytes) ||
      input.sizeBytes < 1 ||
      input.sizeBytes > VIDEO_LIMITS.MAX_THUMBNAIL_SIZE
    ) {
      throw new Error("Thumbnail size is outside the allowed limit");
    }

    const mimeType = normalizeVideoMimeType(input.mimeType);
    const prefix = this.getVideoPendingPrefix(input);
    const extension = getThumbnailFileExtension(mimeType);
    const key = `${prefix}/${randomUUID().replaceAll("-", "")}.${extension}`;

    const command = new PutObjectCommand({
      Bucket: this.config.R2_BUCKET_NAME,
      Key: key,
      ContentType: mimeType,
      ContentLength: input.sizeBytes,
      CacheControl: "public, max-age=31536000, immutable",
    });

    const url = await getSignedUrl(this.client, command, {
      expiresIn: VIDEO_LIMITS.UPLOAD_URL_EXPIRES_IN_SECONDS,
    });

    return {
      key,
      url,
      headers: { "Content-Type": mimeType },
      expiresInSeconds: VIDEO_LIMITS.UPLOAD_URL_EXPIRES_IN_SECONDS,
    };
  }

  /**
   * Create a presigned PUT for a direct browser-to-R2 photo upload.
   *
   * Content-Type and Content-Length are signed, so the browser must send the
   * same values. Size is re-checked after the upload with HeadObject because
   * R2 does not support presigned POST size policies.
   */
  async createPhotoUploadUrl(
    input: PhotoUploadUrlInput,
  ): Promise<PhotoUploadUrlResult> {
    if (!isAllowedPhotoUploadMimeType(input.mimeType)) {
      throw new Error("Unsupported photo type");
    }

    if (
      !Number.isInteger(input.sizeBytes) ||
      input.sizeBytes < 1 ||
      input.sizeBytes > PHOTO_LIMITS.MAX_UPLOAD_SIZE
    ) {
      throw new Error("Photo size is outside the allowed limit");
    }

    const mimeType = normalizePhotoMimeType(input.mimeType);
    const prefix = this.getPhotoPendingPrefix(input);
    const extension = getPhotoFileExtension(mimeType);
    const key = `${prefix}/${randomUUID().replaceAll("-", "")}.${extension}`;

    const command = new PutObjectCommand({
      Bucket: this.config.R2_BUCKET_NAME,
      Key: key,
      ContentType: mimeType,
      ContentLength: input.sizeBytes,
    });

    const url = await getSignedUrl(this.client, command, {
      expiresIn: PHOTO_UPLOAD_URL_EXPIRES_IN_SECONDS,
    });

    return {
      key,
      url,
      headers: { "Content-Type": mimeType },
      expiresInSeconds: PHOTO_UPLOAD_URL_EXPIRES_IN_SECONDS,
    };
  }

  /**
   * Read object metadata. Returns null when the object does not exist.
   */
  async headObject(storedPath: string) {
    try {
      const response = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.config.R2_BUCKET_NAME,
          Key: storedPath,
        }),
      );

      return {
        contentLength: response.ContentLength ?? 0,
        contentType: response.ContentType ?? "",
      };
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        ("$metadata" in error || "name" in error)
      ) {
        const status = (error as { $metadata?: { httpStatusCode?: number } })
          .$metadata?.httpStatusCode;
        if (
          status === 404 ||
          (error as { name?: string }).name === "NotFound"
        ) {
          return null;
        }
      }
      throw error;
    }
  }

  /** Read the first bytes of an object for magic-byte sniffing. */
  async readObjectPrefix(storedPath: string, byteCount = 32) {
    const response = await this.client.send(
      new GetObjectCommand({
        Bucket: this.config.R2_BUCKET_NAME,
        Key: storedPath,
        Range: `bytes=0-${Math.max(byteCount - 1, 0)}`,
      }),
    );

    if (!response.Body) {
      throw new Error("Object body is empty");
    }

    const bytes = await response.Body.transformToByteArray();
    return Buffer.from(bytes);
  }

  /** Copy a verified pending object to its final videos/ key. */
  async copyObject(sourceKey: string, destinationKey: string) {
    await this.client.send(
      new CopyObjectCommand({
        Bucket: this.config.R2_BUCKET_NAME,
        Key: destinationKey,
        CopySource: `${this.config.R2_BUCKET_NAME}/${sourceKey}`,
        MetadataDirective: "COPY",
      }),
    );
  }

  /**
   * Presigned playback URL. Deliberately omits `Content-Disposition`, so the
   * browser can stream the video inline instead of downloading it.
   */
  async getPlaybackUrl(input: {
    storedPath: string;
    expiresInSeconds?: number;
  }): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.config.R2_BUCKET_NAME,
      Key: input.storedPath,
    });

    return await getSignedUrl(this.client, command, {
      expiresIn:
        input.expiresInSeconds ?? VIDEO_LIMITS.PLAYBACK_URL_EXPIRES_IN_SECONDS,
    });
  }

  /** Presigned inline URL for a poster image. */
  async getThumbnailUrl(storedPath: string): Promise<string> {
    return this.getPlaybackUrl({
      storedPath,
      expiresInSeconds: VIDEO_LIMITS.THUMBNAIL_URL_EXPIRES_IN_SECONDS,
    });
  }

  /**
   * Upload the spreadsheet a form was created from.
   *
   * These files are deliberately not written to the `FileUpload` table, so
   * they do not count against the respondent file-upload quota or retention.
   * They live in the same bucket under `spreadsheet-sources/` and are deleted
   * when the form is deleted.
   */
  async uploadSpreadsheetSource(input: {
    file: { name: string; size: number; buffer: Buffer };
    organizationId: string;
  }): Promise<{ storedPath: string; fileSize: number }> {
    if (!input.file.name.toLowerCase().endsWith(".xlsx")) {
      throw new Error("Only .xlsx spreadsheets are supported");
    }

    const timestamp = Date.now();
    const randomSuffix = Math.random().toString(36).substring(2, 8);
    const storedPath = `spreadsheet-sources/${input.organizationId}/${timestamp}-${randomSuffix}.xlsx`;

    try {
      const command = new PutObjectCommand({
        Bucket: this.config.R2_BUCKET_NAME,
        Key: storedPath,
        Body: input.file.buffer,
        ContentType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        Metadata: {
          originalName: input.file.name,
          organizationId: input.organizationId,
          uploadedAt: new Date().toISOString(),
        },
      });

      await this.client.send(command);

      return {
        storedPath,
        fileSize: input.file.size,
      };
    } catch (error) {
      throw new Error(
        `Failed to upload spreadsheet: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  }

  /** Read an object into memory. Used to rebuild the filled Excel download. */
  async getFileBuffer(storedPath: string): Promise<Buffer> {
    try {
      const command = new GetObjectCommand({
        Bucket: this.config.R2_BUCKET_NAME,
        Key: storedPath,
      });

      const response = await this.client.send(command);
      if (!response.Body) {
        throw new Error("File body is empty");
      }

      const bytes = await response.Body.transformToByteArray();
      return Buffer.from(bytes);
    } catch (error) {
      throw new Error(
        `Failed to read file: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  }

  /**
   * Delete a file from R2 storage
   */
  async deleteFile(storedPath: string): Promise<void> {
    try {
      const command = new DeleteObjectCommand({
        Bucket: this.config.R2_BUCKET_NAME,
        Key: storedPath,
      });

      await this.client.send(command);
    } catch (error) {
      throw new Error(
        `Failed to delete file: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  }

  /**
   * Check if a file exists in storage
   */
  async fileExists(storedPath: string): Promise<boolean> {
    try {
      const command = new HeadObjectCommand({
        Bucket: this.config.R2_BUCKET_NAME,
        Key: storedPath,
      });

      await this.client.send(command);
      return true;
    } catch (_error) {
      return false;
    }
  }
}

/**
 * Default file storage service instance
 */
export const fileStorageService = new FileStorageService();
