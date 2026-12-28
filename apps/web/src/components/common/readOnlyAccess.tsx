"use client";

import type { OrganizationPermissions } from "@convoform/api/src/lib/permissions";
import { Eye } from "lucide-react";
import type { ReactNode } from "react";

import { usePermission } from "@/contexts/OrganizationRoleContext";
import { cn } from "@/lib/utils";

type AccessProps = {
  permissions: OrganizationPermissions;
  className?: string;
};

/**
 * Disables every control inside it for people without the permissions. They can
 * still read the current values.
 */
export function PermissionFieldset({
  permissions,
  className,
  children,
}: Readonly<AccessProps & { children: ReactNode }>) {
  return (
    <fieldset
      disabled={!usePermission(permissions)}
      // Some controls open on pointer down, which `disabled` alone lets through.
      className={cn("min-w-0 [&_:disabled]:pointer-events-none", className)}
    >
      {children}
    </fieldset>
  );
}

/** Explains why the controls on a page are disabled or missing. */
export function ReadOnlyNotice({
  permissions,
  className,
}: Readonly<AccessProps>) {
  if (usePermission(permissions)) {
    return null;
  }

  return (
    <p
      className={cn(
        "mb-4 flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm text-muted-foreground",
        className,
      )}
    >
      <Eye className="size-4 shrink-0" aria-hidden="true" />
      View only. Only owners and admins can make changes.
    </p>
  );
}
