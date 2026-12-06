"use client";

import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  Skeleton,
  toast,
} from "@convoform/ui";
import { Building2, Check, Mail, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { authClient } from "@/lib/auth-client";
import {
  marketingCardClass,
  marketingPrimaryButtonClass,
  marketingSecondaryButtonClass,
} from "@/lib/marketingStyles";
import { postInvitationPath } from "@/lib/postInvitationPath";

type InvitationDetails = {
  id: string;
  organizationId: string;
  organizationName: string;
  email: string;
  role: string;
  status: string;
  expiresAt: string | Date;
  inviterEmail?: string | null;
};

function formatDate(value: string | Date) {
  return new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const pageTitleClass =
  "font-display text-2xl font-semibold leading-tight tracking-tight text-foreground";
const cardClass = `${marketingCardClass} w-full max-w-md`;
const iconClass =
  "mb-2 flex size-10 items-center justify-center rounded-full bg-marketing-blue-50 text-marketing-blue-600";

export function AcceptInvitation({ invitationId }: { invitationId: string }) {
  const router = useRouter();
  const { data: session, isPending: isSessionPending } =
    authClient.useSession();
  const [invitation, setInvitation] = useState<InvitationDetails | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasLoadedInvitation, setHasLoadedInvitation] = useState(false);
  const [pendingAction, setPendingAction] = useState<
    "accept" | "decline" | null
  >(null);
  const [error, setError] = useState<string | null>(null);

  const redirectPath = `/accept-invitation/${invitationId}`;
  const signInHref = `/auth/sign-in?redirect_url=${encodeURIComponent(redirectPath)}`;
  const registerHref = `/auth/register?redirect_url=${encodeURIComponent(redirectPath)}`;
  const isSubmitting = pendingAction !== null;
  const userId = session?.user.id;

  useEffect(() => {
    if (!userId) {
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setHasLoadedInvitation(false);
    setError(null);

    void authClient.organization
      .getInvitation({ query: { id: invitationId } })
      .then(({ data, error: requestError }) => {
        if (cancelled) {
          return;
        }

        if (requestError) {
          setError(
            requestError.message ??
              "This invitation is invalid, expired, or belongs to another email address.",
          );
          return;
        }

        setInvitation(data as InvitationDetails);
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
          setHasLoadedInvitation(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [userId, invitationId]);

  const acceptInvitation = async () => {
    if (!invitation) {
      return;
    }

    setPendingAction("accept");

    try {
      const { error: acceptError } =
        await authClient.organization.acceptInvitation({ invitationId });

      if (acceptError) {
        setPendingAction(null);
        toast.error(acceptError.message ?? "Could not accept the invitation");
        return;
      }

      const { error: activeError } = await authClient.organization.setActive({
        organizationId: invitation.organizationId,
      });

      if (activeError) {
        setPendingAction(null);
        toast.error(
          "You joined the organization, but it could not be opened. Choose it from All organizations.",
        );
        router.push("/organizations");
        router.refresh();
        return;
      }

      toast.success(`Joined ${invitation.organizationName}`);
      router.push(postInvitationPath());
      router.refresh();
    } catch {
      setPendingAction(null);
      toast.error(
        "Could not finish accepting the invitation. Choose it from All organizations.",
      );
      router.push("/organizations");
      router.refresh();
    }
  };

  const rejectInvitation = async () => {
    setPendingAction("decline");

    try {
      const { error: rejectError } =
        await authClient.organization.rejectInvitation({ invitationId });

      if (rejectError) {
        setPendingAction(null);
        toast.error(rejectError.message ?? "Could not decline the invitation");
        return;
      }

      router.push("/organizations");
      router.refresh();
    } catch {
      setPendingAction(null);
      toast.error("Could not decline the invitation. Try again.");
    }
  };

  if (isSessionPending) {
    return (
      <Card className={cardClass}>
        <CardContent className="p-6">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="mt-4 h-4 w-full" />
          <Skeleton className="mt-2 h-4 w-2/3" />
        </CardContent>
      </Card>
    );
  }

  if (!session) {
    return (
      <Card className={cardClass}>
        <CardHeader>
          <div className={iconClass}>
            <Mail className="size-5" />
          </div>
          <h1 className={pageTitleClass}>
            You&apos;re invited to an organization
          </h1>
          <CardDescription>
            Sign in with the email address that received the invitation to
            accept it.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <Button asChild className={marketingPrimaryButtonClass}>
            <Link href={signInHref}>Sign in to accept</Link>
          </Button>
          <Button
            variant="secondary"
            asChild
            className={marketingSecondaryButtonClass}
          >
            <Link href={registerHref}>Create an account</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (isLoading || (session && !hasLoadedInvitation)) {
    return (
      <Card className={cardClass}>
        <CardContent className="p-6">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="mt-4 h-4 w-full" />
          <Skeleton className="mt-2 h-4 w-2/3" />
        </CardContent>
      </Card>
    );
  }

  if (error || !invitation) {
    return (
      <Card className={cardClass}>
        <CardHeader>
          <h1 className={pageTitleClass}>Invitation unavailable</h1>
          <CardDescription>
            {error ??
              "This invitation is invalid or has already been used. Ask the organization owner to send a new one."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <Button
            variant="secondary"
            className={marketingSecondaryButtonClass}
            onClick={async () => {
              const { error: signOutError } = await authClient.signOut();
              if (signOutError) {
                toast.error(
                  signOutError.message ?? "Could not sign out. Try again.",
                );
                return;
              }
              router.push(signInHref);
            }}
          >
            Sign in with a different account
          </Button>
          <Button variant="link" asChild className="text-marketing-blue-600">
            <Link href="/organizations">Back to organizations</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const alreadyMember = invitation.status !== "pending";

  return (
    <Card className={cardClass}>
      <CardHeader>
        <div className={iconClass}>
          <Building2 className="size-5" />
        </div>
        <h1 className={pageTitleClass}>Join {invitation.organizationName}</h1>
        <CardDescription>
          {invitation.inviterEmail
            ? `${invitation.inviterEmail} invited ${invitation.email}`
            : `${invitation.email} was invited`}{" "}
          to join as{" "}
          <span className="font-medium capitalize">{invitation.role}</span>.
          <span className="mt-2 block text-xs">
            This invitation expires on {formatDate(invitation.expiresAt)}.
          </span>
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {alreadyMember ? (
          <>
            <p className="text-sm text-muted-foreground">
              This invitation is no longer pending.
            </p>
            <Button asChild className={marketingPrimaryButtonClass}>
              <Link href="/dashboard">Go to dashboard</Link>
            </Button>
          </>
        ) : (
          <>
            <Button
              className={marketingPrimaryButtonClass}
              onClick={() => {
                void acceptInvitation();
              }}
              disabled={isSubmitting}
            >
              <Check className="me-2 size-4" />
              {pendingAction === "accept"
                ? "Accepting..."
                : "Accept invitation"}
            </Button>
            <Button
              variant="secondary"
              className={marketingSecondaryButtonClass}
              onClick={() => {
                void rejectInvitation();
              }}
              disabled={isSubmitting}
            >
              <X className="me-2 size-4" />
              {pendingAction === "decline" ? "Declining..." : "Decline"}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
