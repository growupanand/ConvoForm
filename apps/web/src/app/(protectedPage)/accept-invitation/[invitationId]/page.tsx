import type { Metadata } from "next";

import { PublicLayoutHeader } from "@/components/common/publicLayout/publicLayoutHeader";
import { AcceptInvitation } from "./_components/acceptInvitation";

export const metadata: Metadata = {
  title: "Accept invitation",
};

export default async function Page({
  params,
}: {
  params: Promise<{ invitationId: string }>;
}) {
  const { invitationId } = await params;

  return (
    <div className="min-h-screen flex flex-col">
      <PublicLayoutHeader hideSignIn />
      <div className="flex grow items-center justify-center px-4 py-10">
        <AcceptInvitation invitationId={invitationId} />
      </div>
    </div>
  );
}
