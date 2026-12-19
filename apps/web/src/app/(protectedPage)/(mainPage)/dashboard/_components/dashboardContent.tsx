"use client";

import { useOrgId } from "@/contexts/OrgIdContext";

import { ConversationsStats } from "@/components/statsComponents/conversationsStats";
import { RecentResponsesCard } from "./recentResponseCard";

export function DashboardContent() {
  const orgId = useOrgId();

  return (
    <div className="grid gap-10 grid-cols-10">
      <div className="col-span-7 ">
        <ConversationsStats key={orgId} />
      </div>
      <div className="col-span-3">
        <RecentResponsesCard key={orgId} take={10} />
      </div>
    </div>
  );
}
