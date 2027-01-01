"use client";

import type { AnalyticsRange } from "@convoform/api";
import { usePathname, useSearchParams } from "next/navigation";
import { createContext, useContext } from "react";

import { parseRange } from "./timeline.utils";

export type AnalyticsPeriod = { range: AnalyticsRange; timeZone: string };

/** The period of the shown numbers, for lists that load more on their own. */
export const AnalyticsPeriodContext = createContext<AnalyticsPeriod>({
  range: "all",
  timeZone: "UTC",
});

export function useAnalyticsPeriod() {
  return useContext(AnalyticsPeriodContext);
}

const RANGE_PARAM = "period";

/** Kept in the address, so that it survives a reload, going back and sharing. */
export function useAnalyticsRange() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const setRange = (range: AnalyticsRange) => {
    const params = new URLSearchParams(searchParams);
    if (range === "all") params.delete(RANGE_PARAM);
    else params.set(RANGE_PARAM, range);
    const search = params.toString();
    // Not a navigation: only this page's own data depends on it.
    window.history.replaceState(
      null,
      "",
      search ? `${pathname}?${search}` : pathname,
    );
  };

  return [parseRange(searchParams.get(RANGE_PARAM)), setRange] as const;
}
