"use client";

import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Skeleton,
  toast,
} from "@convoform/ui";
import {
  Building2,
  Check,
  ChevronsUpDown,
  Mail,
  Pencil,
  Plus,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";

import { CreateOrganizationDialog } from "@/components/createOrganizationDialog";
import { ReceivedInvitations } from "@/components/receivedInvitations";
import { RenameOrganizationDialog } from "@/components/renameOrganizationDialog";
import { authClient } from "@/lib/auth-client";

function isPersonalWorkspace(organization: { slug: string }) {
  return organization.slug.startsWith("personal-");
}

export function OrganizationSwitcher({
  compact = false,
}: { compact?: boolean }) {
  const router = useRouter();
  const { data: organizations, isPending } = authClient.useListOrganizations();
  const { data: activeOrganization, isPending: isActiveOrganizationPending } =
    authClient.useActiveOrganization();
  const { data: session, isPending: isSessionPending } =
    authClient.useSession();
  const [isCreating, setIsCreating] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [invitationsOpen, setInvitationsOpen] = useState(false);
  const [invitationCount, setInvitationCount] = useState(0);

  const refreshInvitationCount = useCallback(async () => {
    try {
      const { data, error } =
        await authClient.organization.listUserInvitations();
      if (!error) {
        setInvitationCount(data?.length ?? 0);
      }
    } catch {
      // Keep the last known count; the invitation dialog reports its own
      // loading error if the request fails there too.
    }
  }, []);

  const selectOrganization = async (organizationId: string) => {
    if (activeOrganization?.id === organizationId) {
      return;
    }

    try {
      const { error } = await authClient.organization.setActive({
        organizationId,
      });

      if (error) {
        toast.error(error.message ?? "Could not switch organization");
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      toast.error("Could not switch organization. Try again.");
    }
  };

  if (isPending || isActiveOrganizationPending || isSessionPending) {
    return <Skeleton className={compact ? "size-8" : "h-8 w-40"} />;
  }

  const currentMember = activeOrganization?.members.find(
    (member) => member.userId === session?.user.id,
  );
  const canRename = currentMember?.role === "owner";
  const activeOrganizationName =
    activeOrganization?.name ?? "Select organization";
  const compactTriggerLabel = activeOrganization?.name
    ? `${activeOrganization.name} organization menu`
    : "Organization menu";

  return (
    <>
      <DropdownMenu
        onOpenChange={(open) => {
          if (open) {
            void refreshInvitationCount();
          }
        }}
      >
        <DropdownMenuTrigger asChild>
          {compact ? (
            <Button
              variant="ghost"
              size="icon"
              className="size-9"
              aria-label={compactTriggerLabel}
              title={activeOrganizationName}
            >
              <Building2 className="size-4" />
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="h-9 w-full justify-between px-2"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Building2 className="size-4 shrink-0" />
                <span className="sr-only">Organization menu: </span>
                <span className="truncate text-sm font-medium">
                  {activeOrganizationName}
                </span>
              </span>
              <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
            </Button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-60">
          <DropdownMenuLabel>
            {activeOrganization?.name ?? "Organizations"}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <div className="max-h-64 overflow-y-auto overscroll-contain">
            {organizations?.length ? (
              organizations.map((organization) => (
                <DropdownMenuItem
                  key={organization.id}
                  onSelect={() => {
                    void selectOrganization(organization.id);
                  }}
                >
                  <Check
                    className={`me-2 size-4 shrink-0 ${
                      activeOrganization?.id === organization.id
                        ? "opacity-100"
                        : "opacity-0"
                    }`}
                  />
                  <span className="min-w-0 flex-1 truncate">
                    {organization.name}
                  </span>
                  {isPersonalWorkspace(organization) ? (
                    <Badge
                      variant="outline"
                      className="ms-2 shrink-0 px-1.5 py-0 text-[10px] font-medium"
                    >
                      Personal
                    </Badge>
                  ) : null}
                </DropdownMenuItem>
              ))
            ) : (
              <DropdownMenuItem disabled>No organizations yet</DropdownMenuItem>
            )}
          </div>
          <DropdownMenuSeparator />
          {canRename ? (
            <DropdownMenuItem onSelect={() => setRenameOpen(true)}>
              <Pencil className="me-2 size-4" />
              Rename organization
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem asChild>
            <Link href="/settings/members">
              <Users className="me-2 size-4" />
              Members
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              setInvitationsOpen(true);
            }}
          >
            <Mail className="me-2 size-4" />
            Invitations
            {invitationCount > 0 ? (
              <Badge variant="secondary" className="ms-auto">
                {invitationCount}
              </Badge>
            ) : null}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/organizations">
              <Building2 className="me-2 size-4" />
              All organizations
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setIsCreating(true)}>
            <Plus className="me-2 size-4" />
            Create organization
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog
        open={invitationsOpen}
        onOpenChange={(open) => {
          setInvitationsOpen(open);
          if (!open) {
            void refreshInvitationCount();
          }
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-md overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Invitations</DialogTitle>
            <DialogDescription>
              Organization invitations sent to your email address.
            </DialogDescription>
          </DialogHeader>
          <ReceivedInvitations
            showHeading={false}
            onChanged={(action) => {
              if (action === "accepted") {
                setInvitationsOpen(false);
              }
              void refreshInvitationCount();
            }}
            emptyState={
              <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
                <Mail className="size-4" />
                No pending invitations.
              </div>
            }
          />
          <DialogFooter className="sm:justify-start">
            <Button variant="link" asChild className="px-0">
              <Link href="/settings/invitations">View all invitations</Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CreateOrganizationDialog
        open={isCreating}
        onOpenChange={setIsCreating}
      />
      {activeOrganization ? (
        <RenameOrganizationDialog
          open={renameOpen}
          onOpenChange={setRenameOpen}
          organizationId={activeOrganization.id}
          currentName={activeOrganization.name}
        />
      ) : null}
    </>
  );
}
