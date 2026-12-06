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
        className="inline-flex items-center gap-2 rounded-full px-2.5 py-2 text-sm font-medium text-marketing-muted transition-colors duration-150 hover:text-marketing-ink"
      >
        <LayoutDashboard className="size-4" aria-hidden="true" />
        <span className="max-[899px]:hidden">Dashboard</span>
      </Link>
      <UserMenu />
    </div>
  );
}
