// import NavigationCardContent from "@/app/(protectedPage)/(mainPage)/_components/navigationCardContent";
import { AppSidebar } from "@/components/app-sidebar";
import { OrgIdProvider } from "@/contexts/OrgIdContext";
import { OrganizationRoleProvider } from "@/contexts/OrganizationRoleContext";
import { getMembershipOrRedirect } from "@/lib/getOrganizationId";
import { SidebarInset, SidebarProvider } from "@convoform/ui";

type Props = {
  children: React.ReactNode;
};

export default async function Layout({ children }: Readonly<Props>) {
  const { orgId, orgRole } = await getMembershipOrRedirect();

  return (
    <OrganizationRoleProvider role={orgRole}>
      <SidebarProvider>
        <div className="flex w-full h-screen flex-row ">
          <AppSidebar orgId={orgId} />
          <SidebarInset className="bg-white">
            <main className="h-full  grow overflow-auto px-3 lg:px-5 lg:py-5">
              <OrgIdProvider orgId={orgId}>{children}</OrgIdProvider>
            </main>
          </SidebarInset>
        </div>
      </SidebarProvider>
    </OrganizationRoleProvider>
  );
}
