/**
 * After accepting an invitation, desktop users land in the dashboard. Mobile
 * users land on the organization picker, which is the mobile-allowed surface
 * that shows the joined organization instead of the desktop hand-off gate.
 */
export function postInvitationPath() {
  if (typeof window === "undefined") {
    return "/organizations";
  }

  return window.matchMedia("(min-width: 1024px)").matches
    ? "/dashboard"
    : "/organizations";
}
