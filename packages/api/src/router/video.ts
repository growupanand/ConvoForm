import { analytics } from "@convoform/analytics";
import {
  fileStorageService,
  isValidImageMagicBytes,
  isValidVideoMagicBytes,
} from "@convoform/file-storage";
import { enforceRateLimit } from "@convoform/rate-limiter";

import { assertConversationToken } from "../lib/conversationToken";
import { type VideoRouterDeps, createVideoRouter } from "./videoRouterFactory";

const deps: VideoRouterDeps = {
  fileStorageService,
  analytics,
  enforceRateLimit,
  assertConversationToken,
  isValidVideoMagicBytes,
  isValidImageMagicBytes,
};

export const videoRouter = createVideoRouter(deps);
