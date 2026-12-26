import { TRPCError } from "@trpc/server";
import { isOrganizationAdmin } from "../actions/organization/isOrganizationAdmin";
import { orgProtectedProcedure } from "./orgProtectedProcedure";

/**
 * Organization-scoped procedure for owners and admins only.
 *
 * The role is read from OrganizationMember on every call, so a demoted member
 * loses access immediately even if their session is older.
 */
export const orgAdminProcedure = orgProtectedProcedure.use(
  async ({ ctx, next }) => {
    if (!(await isOrganizationAdmin(ctx.orgId, ctx.userId, ctx))) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Only organization owners and admins can do this",
      });
    }

    return next({ ctx });
  },
);
