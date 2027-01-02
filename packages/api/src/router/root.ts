import { createTRPCRouter } from "../trpc";
import { aiFormGenerationRouter } from "./aiFormGeneration";
import { aiProviderRouter } from "./aiProvider";
import { channelConnectionRouter } from "./channelConnection";
import { conversationRouter } from "./conversation";
import { emailRouter } from "./email";
import { fileUploadRouter } from "./fileUpload";
import { formRouter } from "./form";
import { formDesignRouter } from "./formDesign";
import { formFieldRouter } from "./formField";
import { googleRouter } from "./google";
import { integrationRouter } from "./integration";
import { metricsRouter } from "./metrics";
import { organizationRouter } from "./organization";
import { photoRouter } from "./photo";
import { realtimeRouter } from "./realtime";
import { spreadsheetRouter } from "./spreadsheet";
import { usageRouter } from "./usage";
import { videoRouter } from "./video";
import { webhookEndpointRouter } from "./webhookEndpoint";

/**
 * This is the primary router for your server.
 *
 * All routers added in /api/routers should be manually added here.
 */
export const appRouter = createTRPCRouter({
  form: formRouter,
  conversation: conversationRouter,
  channelConnection: channelConnectionRouter,
  fileUpload: fileUploadRouter,
  video: videoRouter,
  photo: photoRouter,
  metrics: metricsRouter,
  webhookEndpoint: webhookEndpointRouter,
  organization: organizationRouter,
  formField: formFieldRouter,
  formDesign: formDesignRouter,
  usage: usageRouter,
  google: googleRouter,
  aiFormGeneration: aiFormGenerationRouter,
  aiProvider: aiProviderRouter,
  email: emailRouter,
  integration: integrationRouter,
  spreadsheet: spreadsheetRouter,
  realtime: realtimeRouter,
});

// export type definition of API
export type AppRouter = typeof appRouter;
