import { eq } from "@convoform/db";
import { organization } from "@convoform/db/src/schema";

import { orgProtectedProcedure } from "../procedures/orgProtectedProcedure";
import { createTRPCRouter } from "../trpc";

export const organizationRouter = createTRPCRouter({
  /** The caller's active organization. */
  getOne: orgProtectedProcedure.query(async ({ ctx }) => {
    return await ctx.db.query.organization.findFirst({
      where: eq(organization.id, ctx.orgId),
    });
  }),
});
