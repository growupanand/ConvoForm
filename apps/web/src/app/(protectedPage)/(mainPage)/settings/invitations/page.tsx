import type { Metadata } from "next";

import { ReceivedInvitations } from "@/components/receivedInvitations";
import { Card, CardContent } from "@convoform/ui";
import { Mail } from "lucide-react";
import { PageShell } from "../../_components/pageShell";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Invitations",
};

export default function InvitationsPage() {
  return (
    <PageShell title="Invitations">
      <p className="text-sm text-muted-foreground">
        Organization invitations sent to your email address. Accepting one
        switches your active organization.
      </p>
      <div className="mt-4">
        <ReceivedInvitations
          showHeading={false}
          emptyState={
            <Card>
              <CardContent className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
                <Mail className="size-4" />
                No pending invitations.
              </CardContent>
            </Card>
          }
        />
      </div>
    </PageShell>
  );
}
