import { eq } from "@convoform/db";
import { organization } from "@convoform/db/src/schema";
import { featureFlagService } from "@convoform/feature-flags";
import { z } from "zod/v4";

import { authProtectedProcedure } from "../procedures/authProtectedProcedure";
import { orgProtectedProcedure } from "../procedures/orgProtectedProcedure";
import { createTRPCRouter } from "../trpc";

export const organizationRouter = createTRPCRouter({
  getOne: authProtectedProcedure
    .input(
      z.object({
        organizationId: z.string().min(1),
      }),
    )
    .query(async ({ input, ctx }) => {
      return await ctx.db.query.organization.findFirst({
        where: eq(organization.id, input.organizationId),
      });
    }),

  /**
   * Flags the editor needs in the browser. Only the server can evaluate
   * PostHog, so the editor asks for this instead of reading env vars.
   */
  getFeatureFlags: orgProtectedProcedure.query(async ({ ctx }) => {
    const videoFieldBeta = await featureFlagService.isFeatureEnabled(
      "video-field-beta",
      {
        distinctId: ctx.userId,
        organizationId: ctx.orgId,
        groupType: "organization",
        groupKey: ctx.orgId,
      },
    );

    return { videoFieldBeta };
  }),
});
