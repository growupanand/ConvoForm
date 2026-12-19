import { analytics } from "@convoform/analytics";
import {
  fileStorageService,
  isValidPhotoMagicBytes,
} from "@convoform/file-storage";
import { enforceRateLimit } from "@convoform/rate-limiter";

import { assertConversationToken } from "../lib/conversationToken";
import { type PhotoRouterDeps, createPhotoRouter } from "./photoRouterFactory";

const deps: PhotoRouterDeps = {
  fileStorageService,
  analytics,
  enforceRateLimit,
  assertConversationToken,
  isValidPhotoMagicBytes,
};

export const photoRouter = createPhotoRouter(deps);
