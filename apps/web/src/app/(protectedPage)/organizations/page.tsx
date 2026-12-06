import { PublicLayoutHeader } from "@/components/common/publicLayout/publicLayoutHeader";
import { auth } from "@convoform/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { OrganizationPicker } from "./organizationPicker";

export const dynamic = "force-dynamic";

export default async function Page() {
  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });

  if (!session) {
    redirect("/auth/sign-in");
  }

  const organizations = await auth.api.listOrganizations({
    headers: requestHeaders,
  });

  return (
    <div className="min-h-screen flex flex-col ">
      <PublicLayoutHeader hideSignIn />
      <div className="flex grow items-center justify-center px-4 py-10">
        <OrganizationPicker
          organizations={organizations}
          activeOrganizationId={session.session.activeOrganizationId ?? null}
        />
      </div>
    </div>
  );
}
