const MARKETING_ROUTES = [
  "/",
  "/use-cases",
  "/changelog",
  "/privacy",
  "/terms",
] as const;

export function isMarketingPath(pathname: string | null) {
  if (!pathname) return false;
  return MARKETING_ROUTES.some((route) =>
    route === "/"
      ? pathname === "/"
      : pathname === route || pathname.startsWith(`${route}/`),
  );
}

/**
 * Respondents never agreed to be recorded, so a form is never recorded.
 * Marketing pages are left out because the recorder is a large bundle.
 */
export function canRecordSession(pathname: string | null) {
  if (!pathname || isMarketingPath(pathname)) return false;
  return pathname !== "/view" && !pathname.startsWith("/view/");
}
