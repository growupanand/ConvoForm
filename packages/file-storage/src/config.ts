import { z } from "zod/v4";

export { BETA_LIMITS } from "./constants";

/**
 * Environment configuration schema for Cloudflare R2 storage
 */
export const r2ConfigSchema = z.object({
  /** Cloudflare R2 Account ID */
  R2_ACCOUNT_ID: z.string().min(1),
  /** Cloudflare R2 Access Key ID */
  R2_ACCESS_KEY_ID: z.string().min(1),
  /** Cloudflare R2 Secret Access Key */
  R2_SECRET_ACCESS_KEY: z.string().min(1),
  /** R2 Bucket Name for file uploads */
  R2_BUCKET_NAME: z.string().min(1),
  /** R2 Public Domain (optional, for direct file access) */
  R2_PUBLIC_DOMAIN: z.string().url().optional(),
});

export type R2Config = z.infer<typeof r2ConfigSchema>;

const REQUIRED_R2_VARIABLES = [
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
] as const;

/**
 * Thrown when storage is used on a server without the R2 settings. Respondents
 * can see the message, so it does not name the missing variables.
 */
export class FileStorageNotConfiguredError extends Error {
  constructor(missingVariables: string[]) {
    super("File storage is not set up on this server.", {
      cause: { errorType: "storage_not_configured", missingVariables },
    });
    this.name = "FileStorageNotConfiguredError";
  }
}

/**
 * Validates and returns R2 configuration from environment variables.
 *
 * R2 is optional, so only call this when storage is actually used.
 */
export function getR2Config(): R2Config {
  const missingVariables = REQUIRED_R2_VARIABLES.filter(
    (name) => !process.env[name],
  );
  if (missingVariables.length > 0) {
    throw new FileStorageNotConfiguredError(missingVariables);
  }

  const config = {
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    R2_BUCKET_NAME: process.env.R2_BUCKET_NAME,
    // docker-compose passes unset variables as empty strings.
    R2_PUBLIC_DOMAIN: process.env.R2_PUBLIC_DOMAIN || undefined,
  };

  try {
    return r2ConfigSchema.parse(config);
  } catch (error) {
    throw new Error(
      `Invalid R2 configuration: ${error instanceof Error ? error.message : "Unknown error"}`,
    );
  }
}
