import { auth } from "@convoform/api";
import { isOrganizationMember } from "@convoform/api/src/actions/organization/isOrganizationMember";
import { db } from "@convoform/db";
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

  const hasOrganizationAccess = await isOrganizationMember(
    orgId,
    session.user.id,
    { db },
  );
  if (!hasOrganizationAccess) {
    redirect("/organizations");
  }

  return orgId;
};

export const getOrgId = async () => {
  const session = await getSession();
  return session?.session.activeOrganizationId ?? null;
};
