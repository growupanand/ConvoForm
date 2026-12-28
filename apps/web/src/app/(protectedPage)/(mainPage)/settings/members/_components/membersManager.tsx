"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  toast,
} from "@convoform/ui";
import { Mail, RefreshCw, Trash2, UserPlus, X } from "lucide-react";
import { useState } from "react";

import { usePermission } from "@/contexts/OrganizationRoleContext";
import { authClient } from "@/lib/auth-client";
import { initials } from "@/lib/initials";

const INVITE_ROLES = ["admin", "member"] as const;

type OrganizationRole = "admin" | "member" | "owner";

function roleBadgeVariant(role: string) {
  if (role === "owner") return "default" as const;
  if (role === "admin") return "customInfo" as const;
  return "secondary" as const;
}

function roleLabel(role: string) {
  if (role === "owner") return "owner";
  if (role === "admin") return "admin";
  return "member";
}

function roleArticle(role: string) {
  return role === "owner" || role === "admin" ? "an" : "a";
}

function roleDescription(role: string) {
  if (role === "owner") {
    return "They will be able to do everything, including renaming the organization and managing other owners.";
  }
  if (role === "admin") {
    return "They will be able to build forms, change settings and manage members, but not owners.";
  }
  return "They will be able to view forms and view or export responses, but not change anything.";
}

function formatDate(value: string | Date) {
  return new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function MembersManager() {
  const { data: session } = authClient.useSession();
  const {
    data: organization,
    isPending: isOrganizationPending,
    refetch,
  } = authClient.useActiveOrganization();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<OrganizationRole>("member");
  const [isInviting, setIsInviting] = useState(false);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [busyInvitationId, setBusyInvitationId] = useState<string | null>(null);
  const [memberToRemove, setMemberToRemove] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [roleChange, setRoleChange] = useState<{
    id: string;
    name: string;
    role: OrganizationRole;
    currentRole: string;
  } | null>(null);
  const [invitationToCancel, setInvitationToCancel] = useState<{
    id: string;
    email: string;
  } | null>(null);

  const members = organization?.members ?? [];
  const pendingInvitations = (organization?.invitations ?? []).filter(
    (invitation) => invitation.status === "pending",
  );
  const currentMember = members.find(
    (member) => member.userId === session?.user.id,
  );
  const canManage = usePermission({ member: ["update"] });
  const canManageOwners = currentMember?.role === "owner";

  const handleInvite = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!organization) {
      return;
    }

    const email = inviteEmail.trim();
    if (!email) {
      return;
    }

    setIsInviting(true);
    try {
      const { error } = await authClient.organization.inviteMember({
        email,
        role: inviteRole,
        organizationId: organization.id,
      });

      if (error) {
        toast.error(error.message ?? "Could not send the invitation");
        return;
      }

      setInviteOpen(false);
      setInviteEmail("");
      setInviteRole("member");
      toast.success("Invitation sent");
      await refetch();
    } catch {
      toast.error("Could not send the invitation. Try again.");
    } finally {
      setIsInviting(false);
    }
  };

  const handleRoleChange = async (memberId: string, role: string) => {
    if (!organization) {
      return;
    }

    setBusyMemberId(memberId);
    try {
      const { error } = await authClient.organization.updateMemberRole({
        memberId,
        role,
        organizationId: organization.id,
      });

      if (error) {
        toast.error(error.message ?? "Could not update the member role");
        return;
      }

      toast.success("Member role updated");
      await refetch();
    } catch {
      toast.error("Could not update the member role. Try again.");
    } finally {
      setBusyMemberId(null);
    }
  };

  const requestRoleChange = (
    member: (typeof members)[number],
    role: OrganizationRole,
  ) => {
    if (role === member.role) {
      return;
    }

    if (role === "owner" || member.role === "owner") {
      setRoleChange({
        id: member.id,
        name: member.user.name || member.user.email,
        role,
        currentRole: member.role,
      });
      return;
    }

    void handleRoleChange(member.id, role);
  };

  const handleRemoveMember = async () => {
    if (!organization || !memberToRemove) {
      return;
    }

    try {
      const { error } = await authClient.organization.removeMember({
        memberIdOrEmail: memberToRemove.id,
        organizationId: organization.id,
      });

      if (error) {
        toast.error(error.message ?? "Could not remove the member");
        return;
      }

      toast.success("Member removed");
      await refetch();
    } catch {
      toast.error("Could not remove the member. Try again.");
    } finally {
      setMemberToRemove(null);
    }
  };

  const handleCancelInvitation = async (invitationId: string) => {
    setBusyInvitationId(invitationId);
    try {
      const { error } = await authClient.organization.cancelInvitation({
        invitationId,
      });

      if (error) {
        toast.error(error.message ?? "Could not cancel the invitation");
        return;
      }

      toast.success("Invitation cancelled");
      await refetch();
    } catch {
      toast.error("Could not cancel the invitation. Try again.");
    } finally {
      setBusyInvitationId(null);
    }
  };

  const handleResendInvitation = async (
    invitationId: string,
    email: string,
    role: string,
  ) => {
    if (!organization) {
      return;
    }

    setBusyInvitationId(invitationId);
    try {
      const { error } = await authClient.organization.inviteMember({
        email,
        role: role as OrganizationRole,
        organizationId: organization.id,
        resend: true,
      });

      if (error) {
        toast.error(error.message ?? "Could not resend the invitation");
        return;
      }

      toast.success("Invitation resent");
      await refetch();
    } catch {
      toast.error("Could not resend the invitation. Try again.");
    } finally {
      setBusyInvitationId(null);
    }
  };

  if (isOrganizationPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!organization) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No active organization</CardTitle>
          <CardDescription>
            Choose or create an organization before managing members.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Team members</h2>
          <p className="text-sm text-muted-foreground">
            People with access to {organization.name}.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Owners and admins build forms and manage members. Members can view
            forms and view or export responses.
          </p>
        </div>
        {canManage ? (
          <Button onClick={() => setInviteOpen(true)}>
            <UserPlus className="me-2 size-4" />
            Invite member
          </Button>
        ) : null}
      </div>

      <Card>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Joined</TableHead>
                {canManage ? (
                  <TableHead className="text-right">Actions</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.map((member) => {
                const isSelf = member.userId === session?.user.id;
                const canEditRole =
                  canManage &&
                  !isSelf &&
                  (member.role !== "owner" || canManageOwners);

                return (
                  <TableRow key={member.id}>
                    <TableCell>
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar className="size-8">
                          {member.user.image ? (
                            <AvatarImage
                              src={member.user.image}
                              alt={member.user.name || member.user.email}
                            />
                          ) : null}
                          <AvatarFallback className="text-xs">
                            {initials(member.user.name, member.user.email)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {member.user.name}
                            {isSelf ? (
                              <span className="text-muted-foreground">
                                {" "}
                                (you)
                              </span>
                            ) : null}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {member.user.email}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      {canEditRole ? (
                        <Select
                          value={member.role}
                          disabled={busyMemberId === member.id}
                          onValueChange={(role) => {
                            requestRoleChange(member, role as OrganizationRole);
                          }}
                        >
                          <SelectTrigger
                            className="h-8 w-32"
                            aria-label={`Role for ${member.user.name || member.user.email}`}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="member">Member</SelectItem>
                            <SelectItem value="admin">Admin</SelectItem>
                            {canManageOwners ? (
                              <SelectItem value="owner">Owner</SelectItem>
                            ) : null}
                          </SelectContent>
                        </Select>
                      ) : (
                        <Badge
                          variant={roleBadgeVariant(member.role)}
                          className="capitalize"
                        >
                          {member.role}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {formatDate(member.createdAt)}
                    </TableCell>
                    {canManage ? (
                      <TableCell className="text-right">
                        {!isSelf &&
                        (member.role !== "owner" || canManageOwners) ? (
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Remove ${member.user.name || member.user.email}`}
                            onClick={() =>
                              setMemberToRemove({
                                id: member.id,
                                name: member.user.name || member.user.email,
                              })
                            }
                          >
                            <Trash2 className="size-4 text-destructive" />
                          </Button>
                        ) : null}
                      </TableCell>
                    ) : null}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </Card>

      <div>
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Pending invitations</h2>
            <p className="text-sm text-muted-foreground">
              Invitations that have not been accepted yet.
            </p>
          </div>
          <Badge variant="secondary">{pendingInvitations.length}</Badge>
        </div>
        <Card>
          {pendingInvitations.length === 0 ? (
            <CardContent className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
              <Mail className="size-4" />
              No pending invitations.
            </CardContent>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Email</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Expires</TableHead>
                    {canManage ? (
                      <TableHead className="text-right">Actions</TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pendingInvitations.map((invitation) => (
                    <TableRow key={invitation.id}>
                      <TableCell className="text-sm">
                        {invitation.email}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={roleBadgeVariant(invitation.role)}
                          className="capitalize"
                        >
                          {invitation.role}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(invitation.expiresAt)}
                      </TableCell>
                      {canManage ? (
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              size="icon"
                              variant="ghost"
                              aria-label={`Resend invitation to ${invitation.email}`}
                              title="Resend invitation"
                              disabled={busyInvitationId === invitation.id}
                              onClick={() => {
                                void handleResendInvitation(
                                  invitation.id,
                                  invitation.email,
                                  invitation.role,
                                );
                              }}
                            >
                              <RefreshCw className="size-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              aria-label={`Cancel invitation for ${invitation.email}`}
                              title="Cancel invitation"
                              disabled={busyInvitationId === invitation.id}
                              onClick={() => {
                                setInvitationToCancel({
                                  id: invitation.id,
                                  email: invitation.email,
                                });
                              }}
                            >
                              <X className="size-4" />
                            </Button>
                          </div>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </Card>
      </div>

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent>
          <form onSubmit={handleInvite}>
            <DialogHeader>
              <DialogTitle>Invite a member</DialogTitle>
              <DialogDescription>
                Send an email invitation to join {organization.name}.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="invite-email">Email address</Label>
                <Input
                  id="invite-email"
                  type="email"
                  autoComplete="email"
                  placeholder="teammate@example.com"
                  value={inviteEmail}
                  onChange={(event) => setInviteEmail(event.target.value)}
                  required
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="invite-role">Role</Label>
                <Select
                  value={inviteRole}
                  onValueChange={(value) =>
                    setInviteRole(value as OrganizationRole)
                  }
                >
                  <SelectTrigger id="invite-role">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {INVITE_ROLES.map((role) => (
                      <SelectItem key={role} value={role}>
                        {role === "admin" ? "Admin" : "Member"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Admins can build forms, change settings and manage members.
                  Members can view forms and view or export responses.
                </p>
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setInviteOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isInviting || !inviteEmail.trim()}
              >
                {isInviting ? "Sending..." : "Send invitation"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(memberToRemove)}
        onOpenChange={(open) => {
          if (!open) {
            setMemberToRemove(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove member?</AlertDialogTitle>
            <AlertDialogDescription>
              {memberToRemove?.name ?? "This member"} will lose access to{" "}
              {organization.name}. Their forms and responses remain in the
              organization.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep member</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={() => {
                void handleRemoveMember();
              }}
            >
              Remove member
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(roleChange)}
        onOpenChange={(open) => {
          if (!open) {
            setRoleChange(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {roleChange?.role === "owner"
                ? `Make ${roleChange.name} an owner?`
                : `Change ${roleChange?.name ?? "this member"}'s role?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {roleChange ? (
                <>
                  {roleChange.name} will become {roleArticle(roleChange.role)}{" "}
                  {roleLabel(roleChange.role)}.{" "}
                  {roleDescription(roleChange.role)}
                  {roleChange.currentRole === "owner" &&
                  roleChange.role !== "owner"
                    ? " This removes their owner access."
                    : ""}
                </>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep role</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const nextRoleChange = roleChange;
                setRoleChange(null);
                if (nextRoleChange) {
                  void handleRoleChange(nextRoleChange.id, nextRoleChange.role);
                }
              }}
            >
              Make {roleChange ? roleLabel(roleChange.role) : "member"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(invitationToCancel)}
        onOpenChange={(open) => {
          if (!open) {
            setInvitationToCancel(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel invitation?</AlertDialogTitle>
            <AlertDialogDescription>
              The invitation link for{" "}
              {invitationToCancel?.email ?? "this invitation"} will stop
              working. You can send a new invitation later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep invitation</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={() => {
                const invitation = invitationToCancel;
                setInvitationToCancel(null);
                if (invitation) {
                  void handleCancelInvitation(invitation.id);
                }
              }}
            >
              Cancel invitation
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
