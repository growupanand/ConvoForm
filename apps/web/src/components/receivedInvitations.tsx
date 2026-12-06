"use client";

import { Badge, Button, Card, Skeleton, toast } from "@convoform/ui";
import { AlertCircle, Check, Mail, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";

import { authClient } from "@/lib/auth-client";
import {
  marketingCardClass,
  marketingPrimaryButtonClass,
  marketingSecondaryButtonClass,
} from "@/lib/marketingStyles";
import { postInvitationPath } from "@/lib/postInvitationPath";

type PendingInvitation = {
  id: string;
  organizationId: string;
  organizationName?: string | null;
  role: string;
  email: string;
  expiresAt: string | Date;
};

function formatDate(value: string | Date) {
  return new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function ReceivedInvitations({
  showHeading = true,
  emptyState,
  onChanged,
  tone = "app",
}: {
  showHeading?: boolean;
  emptyState?: ReactNode;
  onChanged?: (action: "accepted" | "declined") => void;
  tone?: "app" | "marketing";
}) {
  const router = useRouter();
  const [invitations, setInvitations] = useState<PendingInvitation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<
    "accept" | "decline" | null
  >(null);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setError(null);

    void authClient.organization
      .listUserInvitations()
      .then(({ data, error: requestError }) => {
        if (cancelled) {
          return;
        }

        if (requestError) {
          setError(requestError.message ?? "Could not load invitations");
          return;
        }

        setInvitations((data ?? []) as PendingInvitation[]);
      })
      .catch((requestError: unknown) => {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Could not load invitations",
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const acceptInvitation = async (invitation: PendingInvitation) => {
    setPendingId(invitation.id);
    setPendingAction("accept");

    try {
      const { error: acceptError } =
        await authClient.organization.acceptInvitation({
          invitationId: invitation.id,
        });

      if (acceptError) {
        setPendingId(null);
        setPendingAction(null);
        toast.error(acceptError.message ?? "Could not accept the invitation");
        return;
      }

      const { error: activeError } = await authClient.organization.setActive({
        organizationId: invitation.organizationId,
      });

      if (activeError) {
        setPendingId(null);
        setPendingAction(null);
        onChanged?.("accepted");
        toast.error(
          "You joined the organization, but it could not be opened. Choose it from All organizations.",
        );
        router.push("/organizations");
        router.refresh();
        return;
      }

      onChanged?.("accepted");
      toast.success(
        `Joined ${invitation.organizationName ?? "the organization"}`,
      );
      router.push(postInvitationPath());
      router.refresh();
    } catch {
      setPendingId(null);
      setPendingAction(null);
      toast.error(
        "Could not finish accepting the invitation. Choose it from All organizations.",
      );
      router.push("/organizations");
      router.refresh();
    }
  };

  const rejectInvitation = async (invitation: PendingInvitation) => {
    setPendingId(invitation.id);
    setPendingAction("decline");

    try {
      const { error: rejectError } =
        await authClient.organization.rejectInvitation({
          invitationId: invitation.id,
        });

      if (rejectError) {
        setPendingId(null);
        setPendingAction(null);
        toast.error(rejectError.message ?? "Could not decline the invitation");
        return;
      }

      setInvitations((current) =>
        current.filter((item) => item.id !== invitation.id),
      );
      setPendingId(null);
      setPendingAction(null);
      onChanged?.("declined");
    } catch {
      setPendingId(null);
      setPendingAction(null);
      toast.error("Could not decline the invitation. Try again.");
    }
  };

  const cardClass = tone === "marketing" ? `${marketingCardClass} p-4` : "p-4";
  const primaryButtonClass =
    tone === "marketing" ? marketingPrimaryButtonClass : undefined;
  const secondaryButtonClass =
    tone === "marketing" ? marketingSecondaryButtonClass : undefined;

  if (isLoading) {
    return (
      <div className="grid gap-3">
        {showHeading ? (
          <div className="flex items-center gap-2">
            <Skeleton className="size-4 rounded-full" />
            <Skeleton className="h-4 w-28" />
          </div>
        ) : null}
        <Card className={cardClass}>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="mt-3 h-4 w-2/3" />
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="grid gap-3">
        {showHeading ? (
          <div className="flex items-center gap-2">
            <Mail className="size-4 text-muted-foreground" />
            <h2 className="text-sm font-medium">Pending invitations</h2>
          </div>
        ) : null}
        <Card className={cardClass}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
              <AlertCircle className="size-4 shrink-0 text-destructive" />
              <span>Could not load invitations.</span>
            </div>
            <Button
              size="sm"
              variant="secondary"
              className={secondaryButtonClass}
              onClick={() => setReloadKey((current) => current + 1)}
            >
              Try again
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (invitations.length === 0) {
    return emptyState ?? null;
  }

  return (
    <div className="grid gap-3">
      {showHeading ? (
        <div className="flex items-center gap-2">
          <Mail className="size-4 text-muted-foreground" />
          <h2 className="text-sm font-medium">Pending invitations</h2>
          <Badge variant="secondary">{invitations.length}</Badge>
        </div>
      ) : null}
      {invitations.map((invitation) => (
        <Card key={invitation.id} className={cardClass}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">
                {invitation.organizationName ?? "Organization"}
              </p>
              <p className="text-xs text-muted-foreground">
                Invited as <span className="capitalize">{invitation.role}</span>
                {" · "}
                Expires {formatDate(invitation.expiresAt)}
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                className={primaryButtonClass}
                disabled={pendingId !== null}
                onClick={() => {
                  void acceptInvitation(invitation);
                }}
              >
                <Check className="me-1 size-4" />
                {pendingAction === "accept" && pendingId === invitation.id
                  ? "Joining..."
                  : "Accept"}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                className={secondaryButtonClass}
                disabled={pendingId !== null}
                onClick={() => {
                  void rejectInvitation(invitation);
                }}
              >
                <X className="me-1 size-4" />
                {pendingAction === "decline" && pendingId === invitation.id
                  ? "Declining..."
                  : "Decline"}
              </Button>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}
