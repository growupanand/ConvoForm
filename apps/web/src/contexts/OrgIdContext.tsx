"use client";

import { type ReactNode, createContext, useContext } from "react";

const OrgIdContext = createContext<string | null>(null);

/**
 * Shares the active organization id resolved by the main app layout with
 * client pages, so they don't repeat the server-side auth + membership lookup
 * on every navigation.
 */
export function OrgIdProvider({
  orgId,
  children,
}: Readonly<{ orgId: string; children: ReactNode }>) {
  return (
    <OrgIdContext.Provider value={orgId}>{children}</OrgIdContext.Provider>
  );
}

export function useOrgId() {
  return useContext(OrgIdContext);
}
