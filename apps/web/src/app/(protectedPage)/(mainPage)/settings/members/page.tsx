import type { Metadata } from "next";
import { PageShell } from "../../_components/pageShell";
import { MembersManager } from "./_components/membersManager";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Members",
};

export default function MembersPage() {
  return (
    <PageShell title="Members">
      <MembersManager />
    </PageShell>
  );
}
