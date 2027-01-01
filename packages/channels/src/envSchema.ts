import { z } from "zod";

export const channelsEnvSchema = {
  ENCRYPTION_KEY: z.string().min(1),
  // Must match the web app, which sends it to set up and tear down bots.
  INTERNAL_EMAIL_API_SECRET: z.string().min(1),
  // Decrypts organization AI keys (BYOK). Must match the web app. Older
  // versions stay available as AI_CREDENTIALS_MASTER_KEY_V<n>.
  AI_CREDENTIALS_MASTER_KEY: z.string().min(1).optional(),
  AI_CREDENTIALS_MASTER_KEY_VERSION: z.string().optional(),
};
