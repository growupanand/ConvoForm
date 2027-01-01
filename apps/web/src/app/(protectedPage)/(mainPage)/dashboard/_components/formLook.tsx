"use client";

import type { Dashboard } from "@convoform/api";
import { createContext, useContext, useMemo } from "react";

import { CHART_COLORS, SERIES_COLORS } from "@/components/charts/chartColors";
import { getFormLabels } from "./dashboard.utils";

type FormLook = { label: string; color: string };

const FormLookContext = createContext<(formId: string) => FormLook | undefined>(
  () => undefined,
);

/** Gives a form the same name and color in every section. */
export function FormLookProvider({
  forms,
  chartFormIds,
  children,
}: Pick<Dashboard, "forms" | "chartFormIds"> & { children: React.ReactNode }) {
  const getLook = useMemo(() => {
    const labels = getFormLabels(forms);
    return (formId: string) => {
      const label = labels.get(formId);
      if (label === undefined) return undefined;
      const color = SERIES_COLORS[chartFormIds.indexOf(formId)];
      return { label, color: color ?? CHART_COLORS.other };
    };
  }, [forms, chartFormIds]);

  return (
    <FormLookContext.Provider value={getLook}>
      {children}
    </FormLookContext.Provider>
  );
}

export function useFormLook() {
  return useContext(FormLookContext);
}
