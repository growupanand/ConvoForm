"use client";

import { LayoutDashboard } from "lucide-react";
import Link from "next/link";

import { UserMenu } from "@/components/userMenu";
import { authClient } from "@/lib/auth-client";
import { SignInButton } from "./signInButton";

export function HeaderAuth() {
  const { data: session, isPending } = authClient.useSession();

  if (isPending || !session) {
    return <SignInButton />;
  }

  return (
    <div className="flex items-center gap-2">
      <Link
        href="/dashboard"
        className="inline-flex min-h-10 items-center gap-2 rounded-full px-3 font-body text-[0.9375rem] font-medium text-marketing-ink transition-colors duration-150 hover:bg-marketing-sky"
      >
        <LayoutDashboard className="size-4" aria-hidden="true" />
        <span className="max-[899px]:hidden">Dashboard</span>
      </Link>
      <UserMenu />
    </div>
  );
}
