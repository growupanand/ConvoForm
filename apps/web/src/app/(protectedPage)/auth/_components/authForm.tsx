"use client";

import { Button, Input, Label, toast } from "@convoform/ui";
import { Mail } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { authClient } from "@/lib/auth-client";
import {
  marketingCardClass,
  marketingPrimaryButtonClass,
  marketingSecondaryButtonClass,
} from "@/lib/marketingStyles";

type Mode = "sign-in" | "sign-up";

const COPY: Record<
  Mode,
  {
    title: string;
    description: string;
    submit: string;
    switchText: string;
    switchHref: string;
    switchLabel: string;
  }
> = {
  "sign-in": {
    title: "Sign in to ConvoForm",
    description: "Use your Google account or get a sign-in link by email.",
    submit: "Email me a sign-in link",
    switchText: "New to ConvoForm?",
    switchHref: "/auth/register",
    switchLabel: "Create an account",
  },
  "sign-up": {
    title: "Create your ConvoForm account",
    description:
      "Start with Google or get a sign-in link by email. No password needed.",
    submit: "Email me a sign-in link",
    switchText: "Already have an account?",
    switchHref: "/auth/sign-in",
    switchLabel: "Sign in",
  },
};

const pageTitleClass =
  "font-display text-2xl font-semibold leading-tight tracking-tight text-foreground";
const cardClass = `${marketingCardClass} p-6`;

export function AuthForm({
  mode,
  googleEnabled,
}: {
  mode: Mode;
  googleEnabled: boolean;
}) {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [emailSentTo, setEmailSentTo] = useState<string | null>(null);
  const [redirectUrl, setRedirectUrl] = useState<string | undefined>();
  const [redirectReady, setRedirectReady] = useState(false);
  const copy = COPY[mode];
  const showEmailFallbackHint = process.env.NODE_ENV !== "production";

  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get("redirect_url");
    if (raw) {
      try {
        const target = new URL(raw, window.location.origin);
        if (target.origin === window.location.origin) {
          setRedirectUrl(`${target.pathname}${target.search}${target.hash}`);
        }
      } catch {
        // Ignore malformed redirect URLs.
      }
    }
    setRedirectReady(true);
  }, []);

  useEffect(() => {
    if (redirectReady && !isPending && session) {
      router.replace(redirectUrl ?? "/forms");
    }
  }, [redirectReady, isPending, session, router, redirectUrl]);

  const callbackURL = redirectUrl ?? "/dashboard";
  const newUserCallbackURL = redirectUrl ?? "/forms";
  const switchHref = redirectUrl
    ? `${copy.switchHref}?redirect_url=${encodeURIComponent(redirectUrl)}`
    : copy.switchHref;

  const handleGoogleSignIn = async () => {
    setIsSubmitting(true);
    const { error } = await authClient.signIn.social({
      provider: "google",
      callbackURL,
      newUserCallbackURL,
      errorCallbackURL: mode === "sign-up" ? "/auth/register" : "/auth/sign-in",
    });

    if (error) {
      setIsSubmitting(false);
      toast.error(error.message ?? "Could not sign in with Google");
    }
  };

  const handleMagicLink = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      return;
    }

    setIsSubmitting(true);
    const { error } = await authClient.signIn.magicLink({
      email: trimmedEmail,
      name: mode === "sign-up" ? name.trim() || undefined : undefined,
      callbackURL,
      newUserCallbackURL,
      errorCallbackURL: mode === "sign-up" ? "/auth/register" : "/auth/sign-in",
    });

    setIsSubmitting(false);

    if (error) {
      toast.error(error.message ?? "Could not send the sign-in link");
      return;
    }

    setEmailSentTo(trimmedEmail);
  };

  if (emailSentTo) {
    return (
      <div className={cardClass}>
        <div className="mb-3 flex size-10 items-center justify-center rounded-full bg-marketing-blue-50 text-marketing-blue-600">
          <Mail className="size-5" />
        </div>
        <h1 className={pageTitleClass}>Check your email</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          We sent a sign-in link to{" "}
          <span className="font-medium text-foreground">{emailSentTo}</span>.
          The link expires in 5 minutes.
        </p>
        {showEmailFallbackHint ? (
          <p className="mt-3 text-xs text-muted-foreground">
            Local development: if no email provider is configured, the server
            console prints the sign-in link instead.
          </p>
        ) : null}
        <Button
          type="button"
          variant="secondary"
          className={`mt-5 w-full ${marketingSecondaryButtonClass}`}
          onClick={() => setEmailSentTo(null)}
        >
          Use a different email
        </Button>
      </div>
    );
  }

  return (
    <div className={cardClass}>
      <h1 className={pageTitleClass}>{copy.title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{copy.description}</p>

      {googleEnabled ? (
        <>
          <Button
            type="button"
            variant="secondary"
            className={`mt-5 w-full ${marketingSecondaryButtonClass}`}
            disabled={isSubmitting}
            onClick={() => {
              void handleGoogleSignIn();
            }}
          >
            <GoogleIcon className="me-2 size-4" />
            Continue with Google
          </Button>
          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs uppercase tracking-wide text-muted-foreground">
              or
            </span>
            <div className="h-px flex-1 bg-border" />
          </div>
        </>
      ) : null}

      <form onSubmit={handleMagicLink} className={googleEnabled ? "" : "mt-5"}>
        {mode === "sign-up" ? (
          <div className="mb-4 grid gap-2">
            <Label htmlFor="name">Your name (optional)</Label>
            <Input
              id="name"
              name="name"
              autoComplete="name"
              placeholder="Ava Stone"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
        ) : null}
        <div className="grid gap-2">
          <Label htmlFor="email">Email address</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>
        <Button
          type="submit"
          className={`mt-4 w-full ${marketingPrimaryButtonClass}`}
          disabled={isSubmitting || !email.trim()}
        >
          {isSubmitting ? "Sending..." : copy.submit}
        </Button>
      </form>

      <p className="mt-5 text-center text-sm text-muted-foreground">
        {copy.switchText}{" "}
        <Link
          href={switchHref}
          className="font-medium text-foreground underline-offset-4 hover:underline"
        >
          {copy.switchLabel}
        </Link>
      </p>
      <p className="mt-3 text-center text-xs text-muted-foreground">
        By continuing you agree to our{" "}
        <Link href="/terms" className="underline underline-offset-4">
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="underline underline-offset-4">
          Privacy Policy
        </Link>
        .
      </p>
    </div>
  );
}

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.24 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.96 10.96 0 0 0 12 1a11 11 0 0 0-9.82 6.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52Z"
      />
    </svg>
  );
}
