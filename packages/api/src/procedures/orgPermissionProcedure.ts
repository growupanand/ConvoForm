import { TRPCError } from "@trpc/server";
import {
  type OrganizationPermissions,
  roleHasPermission,
} from "../lib/permissions";
import { orgProtectedProcedure } from "./orgProtectedProcedure";

/**
 * Organization-scoped procedure that also requires permissions.
 *
 * `ctx.auth.orgRole` is read from OrganizationMember on every request, so a
 * demoted member loses access immediately even if their session is older.
 *
 * @example
 * ```ts
 * delete: orgPermissionProcedure({ form: ["delete"] }).mutation(...)
 * ```
 */
export const orgPermissionProcedure = (permissions: OrganizationPermissions) =>
  orgProtectedProcedure.use(({ ctx, next }) => {
    if (!roleHasPermission(ctx.auth.orgRole, permissions)) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Only organization owners and admins can do this",
      });
    }

    return next({ ctx });
  });
