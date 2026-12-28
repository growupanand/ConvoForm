import { auth } from "@convoform/api";
import { getOrganizationRole } from "@convoform/api/src/actions/organization/getOrganizationRole";
import { db } from "@convoform/db";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

export const getSession = async () => {
  return auth.api.getSession({ headers: await headers() });
};

/** The active organization and the user's role in it. */
export const getMembershipOrRedirect = async () => {
  const session = await getSession();
  if (!session) {
    redirect("/auth/sign-in");
  }

  const orgId = session.session.activeOrganizationId;
  if (!orgId) {
    redirect("/organizations");
  }

  const orgRole = await getOrganizationRole(orgId, session.user.id, { db });
  if (orgRole === null) {
    redirect("/organizations");
  }

  return { orgId, orgRole };
};

export const getOrgId = async () => {
  const session = await getSession();
  return session?.session.activeOrganizationId ?? null;
};
