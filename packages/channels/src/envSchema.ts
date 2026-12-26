import { z } from "zod";

export const channelsEnvSchema = {
  ENCRYPTION_KEY: z.string().min(1),
  // Decrypts organization AI keys (BYOK). Must match the web app. Older
  // versions stay available as AI_CREDENTIALS_MASTER_KEY_V<n>.
  AI_CREDENTIALS_MASTER_KEY: z.string().min(1).optional(),
  AI_CREDENTIALS_MASTER_KEY_VERSION: z.string().optional(),
};
