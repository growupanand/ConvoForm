"use client";

import { useFormContext } from "@/components/formViewer/formContext";

/** The landing page shows the answers of the demo form to everyone. */
export function PublicDemoNotice() {
  const { t, currentFormDesign } = useFormContext();

  return (
    <p
      className="absolute inset-x-0 bottom-0 z-10 px-4 py-3 text-center text-sm"
      style={{ color: currentFormDesign.fontColor }}
    >
      {t("welcome.publicDemo")}
    </p>
  );
}
