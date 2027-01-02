import { emailEnvSchema } from "@convoform/email/src/env";
import { z } from "zod";

export const apiEnvSchema = {
  ...emailEnvSchema,
  INTERNAL_EMAIL_API_SECRET: z.string().min(1),
  CONVERSATION_TOKEN_SECRET: z.string().min(1).optional(),
  NEXT_PUBLIC_APP_URL: z
    .string()
    .url()
    .optional()
    .refine(
      (val) => !!val || !!process.env.VERCEL_URL,
      "NEXT_PUBLIC_APP_URL or VERCEL_URL is required",
    ),
  // Where other servers reach the web app, when that differs from
  // NEXT_PUBLIC_APP_URL. In Docker, localhost is the calling container itself.
  INTERNAL_APP_URL: z.string().url().optional(),
  // Where the web app reaches the live update server, when that differs from
  // NEXT_PUBLIC_WEBSOCKET_URL, which is the address browsers use.
  INTERNAL_WEBSOCKET_URL: z.string().url().optional(),
  VERCEL_URL: z.string().optional(),
  BETTER_AUTH_SECRET: z.string().min(1),
  BETTER_AUTH_URL: z.url().optional(),
  BETTER_AUTH_TRUSTED_ORIGINS: z.string().optional(),
  OAUTH_PROXY_PRODUCTION_URL: z.url().optional(),
  OAUTH_PROXY_SECRET: z.string().min(1).optional(),
  VERCEL_ENV: z.enum(["production", "preview", "development"]).optional(),
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
  ENCRYPTION_KEY: z.string().min(1),
  // BYOK master key. Required in production once the AI providers feature
  // ships; older versions stay available as AI_CREDENTIALS_MASTER_KEY_V<n>.
  AI_CREDENTIALS_MASTER_KEY: z.string().min(1).optional(),
  AI_CREDENTIALS_MASTER_KEY_VERSION: z.string().optional(),
  CHANNELS_SERVER_URL: z.string().url().optional(),
  // Optional Cloudflare Workflows delivery engine. All three must be set to
  // enable it; otherwise webhook deliveries use the direct adapter.
  CF_ACCOUNT_ID: z.string().optional(),
  CF_API_TOKEN: z.string().optional(),
  CF_WEBHOOK_WORKFLOW_NAME: z.string().optional(),
};
