import { PLAN_LIMITS, formatFileSize } from "@convoform/common";
import { BETA_LIMITS } from "@convoform/file-storage/constants";

/** Beta limits as the public pages word them, read from the enforced values. */
export const betaLimits = {
  responses: PLAN_LIMITS.FREE_RESPONSES,
  forms: PLAN_LIMITS.FREE_FORMS,
  aiForms: PLAN_LIMITS.FREE_AI_GENERATIONS_PER_MONTH,
  aiFields: PLAN_LIMITS.FREE_AI_FIELDS_PER_GENERATION,
  fileStorage: formatFileSize(BETA_LIMITS.MAX_STORAGE_PER_ORG),
  maxFileSize: formatFileSize(BETA_LIMITS.MAX_FILE_SIZE),
  retentionDays: BETA_LIMITS.RETENTION_DAYS,
} as const;

export const betaLimitsSentence = `The beta limits are ${betaLimits.responses} responses per organization and ${betaLimits.fileStorage} of file storage (files up to ${betaLimits.maxFileSize} each, which you can open for ${betaLimits.retentionDays} days).`;
