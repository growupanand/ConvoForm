import { auth } from "@convoform/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

export const getSession = async () => {
  return auth.api.getSession({ headers: await headers() });
};

export const getOrgIdOrRedirect = async () => {
  const session = await getSession();
  if (!session) {
    redirect("/auth/sign-in");
  }

  const orgId = session.session.activeOrganizationId;
  if (!orgId) {
    redirect("/organizations");
  }

  return orgId;
};

export const getOrgId = async () => {
  const session = await getSession();
  return session?.session.activeOrganizationId ?? null;
};
