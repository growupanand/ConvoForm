"use client";

import { usePermission } from "@/contexts/OrganizationRoleContext";
import CreateFormButton from "./createFormButton";
import CreateFromSpreadsheetButton from "./createFromSpreadsheetButton";
import ImportGoogleFormButton from "./importGoogleFormButton";

export function CreateFormActions() {
  if (!usePermission({ form: ["create"] })) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <CreateFormButton />
      <ImportGoogleFormButton />
      <CreateFromSpreadsheetButton />
    </div>
  );
}
