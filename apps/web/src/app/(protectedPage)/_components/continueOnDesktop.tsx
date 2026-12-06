"use client";

import { CONTINUE_ON_DESKTOP_URL } from "@convoform/email/continueOnDesktop";
import { Button, toast } from "@convoform/ui";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePostHog } from "posthog-js/react";
import { useEffect, useState } from "react";

import { BrandLogo } from "@/components/common/brandLogo";
import { authClient } from "@/lib/auth-client";
import {
  marketingPrimaryButtonClass,
  marketingSecondaryButtonClass,
} from "@/lib/marketingStyles";
import { api } from "@/trpc/react";

const RESEND_COOLDOWN_MS = 60_000;

const whatsAppHref = `https://wa.me/?text=${encodeURIComponent(CONTINUE_ON_DESKTOP_URL)}`;

export function ContinueOnDesktop() {
  const pathname = usePathname();
  const posthog = usePostHog();
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const [resendReady, setResendReady] = useState(false);

  const sendLink = api.email.sendContinueOnDesktop.useMutation({
    onSuccess: (result) => {
      setSentEmail(result.email);
      setResendReady(false);
    },
  });

  useEffect(() => {
    if (!sentEmail || resendReady) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setResendReady(true);
    }, RESEND_COOLDOWN_MS);

    return () => window.clearTimeout(timeoutId);
  }, [sentEmail, resendReady]);

  const emailLocked = sentEmail !== null && !resendReady;
  const buttonLabel = sendLink.isPending
    ? "Sending..."
    : emailLocked
      ? `Sent to ${sentEmail}`
      : "Email me a desktop link";

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(CONTINUE_ON_DESKTOP_URL);
      toast.success("Link copied");
      posthog.capture("mobileHandoff:linkCopied", { pathname });
    } catch {
      toast.error("Couldn't copy the link");
    }
  }

  return (
    <div className="fixed inset-0 overflow-y-auto bg-background">
      <div className="flex min-h-full items-center justify-center p-6">
        <div className="w-full max-w-md text-center">
          <h1 className="mb-4 font-display text-3xl font-semibold tracking-tight text-foreground">
            You're in! 🎉
          </h1>
          <p className="mb-6 text-lg text-muted-foreground">
            ConvoForm's form builder works best on a laptop or desktop. We'll
            send you a link so you can pick up right where you left off.
          </p>
          <div className="flex flex-col gap-3">
            <Button
              type="button"
              className={`!h-auto !whitespace-normal w-full break-all px-4 py-3 ${marketingPrimaryButtonClass}`}
              disabled={sendLink.isPending || emailLocked}
              onClick={() => sendLink.mutate()}
            >
              {buttonLabel}
            </Button>
            <Button
              type="button"
              variant="secondary"
              className={`w-full ${marketingSecondaryButtonClass}`}
              onClick={() => {
                void handleCopyLink();
              }}
            >
              Copy link
            </Button>
            <Button
              variant="secondary"
              className={`w-full ${marketingSecondaryButtonClass}`}
              asChild
            >
              <a
                href={whatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  posthog.capture("mobileHandoff:whatsappShared", {
                    pathname,
                  });
                }}
              >
                Share on WhatsApp
              </a>
            </Button>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            Have an invitation?{" "}
            <Link
              href="/organizations"
              className="font-medium text-marketing-blue-600 underline-offset-4 hover:underline"
            >
              View your organizations
            </Link>
            .
          </p>
          <Button
            type="button"
            variant="link"
            className="mt-2 text-marketing-blue-600"
            onClick={() => {
              void authClient.signOut().then(({ error }) => {
                if (error) {
                  toast.error(error.message ?? "Could not sign out");
                  return;
                }
                window.location.assign("/");
              });
            }}
          >
            Sign out
          </Button>
          <div className="mt-6 flex justify-center">
            <BrandLogo
              variant="mark"
              href="/organizations"
              ariaLabel="Choose an organization"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
