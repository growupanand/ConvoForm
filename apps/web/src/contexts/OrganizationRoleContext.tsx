"use client";

import {
  type OrganizationPermissions,
  roleHasPermission,
} from "@convoform/api/src/lib/permissions";
import { type ReactNode, createContext, useContext } from "react";

const OrganizationRoleContext = createContext<string | null>(null);

/**
 * Shares the user's role in the active organization, resolved on the server by
 * the layout, so controls do not flash before the role is known.
 */
export function OrganizationRoleProvider({
  role,
  children,
}: Readonly<{ role: string; children: ReactNode }>) {
  return (
    <OrganizationRoleContext.Provider value={role}>
      {children}
    </OrganizationRoleContext.Provider>
  );
}

/**
 * Only decides what is shown. The API checks the role again on every change.
 *
 * @example
 * ```tsx
 * const canDelete = usePermission({ form: ["delete"] });
 * ```
 */
export function usePermission(permissions: OrganizationPermissions) {
  return roleHasPermission(useContext(OrganizationRoleContext), permissions);
}
