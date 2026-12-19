"use client";

import { SectionHeading, Skeleton } from "@convoform/ui";
import { InboxIcon } from "lucide-react";
import Link from "next/link";

import { EmptyCard } from "@/components/common/emptyCard";
import { FluidHoverList } from "@/components/common/fluidHoverList";
import { ListCard } from "@/components/common/list";
import { ListItem } from "@/components/common/listItem";
import { SkeletonSwap } from "@/components/common/skeletonSwap";
import { timeAgo } from "@/lib/utils";
import { api } from "@/trpc/react";

export function RecentResponsesCard({ take }: Readonly<{ take: number }>) {
  const { data, isLoading } = api.conversation.getRecentResponses.useQuery({
    take: take,
  });

  return (
    <RecentResponsesCardShell>
      <SkeletonSwap
        isLoading={isLoading}
        skeleton={<RecentResponsesListLoading />}
      >
        {data && data.length > 0 ? (
          <FluidHoverList className="divide-border grid divide-y">
            {data.map((response, index) => (
              <ListItem key={response.id} index={index}>
                <Link
                  href={`/forms/${response.formId}/conversations/${response.id}`}
                >
                  <div className="grid  w-full py-1">
                    <span className="text-subtle-foreground text-xs text-nowrap">
                      {timeAgo(response.createdAt)}
                    </span>
                    <div className="flex items-baseline justify-between gap-4 w-full overflow-hidden">
                      <span className="truncate">{response.name}</span>
                      <span className="text-foreground text-xs truncate">
                        {response.form.name}
                      </span>
                    </div>
                  </div>
                </Link>
              </ListItem>
            ))}
          </FluidHoverList>
        ) : (
          <EmptyCard
            title="No recent responses"
            illustration={
              <InboxIcon className="text-muted-foreground h-16 w-16" />
            }
          />
        )}
      </SkeletonSwap>
    </RecentResponsesCardShell>
  );
}

function RecentResponsesCardShell({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div>
      <SectionHeading className="ps-2">Recent responses</SectionHeading>
      <div>{children}</div>
    </div>
  );
}

function RecentResponsesListLoading() {
  return (
    <ListCard>
      {[...Array(3)].map((_, i) => (
        // biome-ignore lint: ignored
        <ListItem key={i}>
          <div className="flex items-start justify-between py-2 px-2">
            <div className="grid gap-1">
              <Skeleton className="h-[10px] w-[150px]" />
              <Skeleton className="h-[8px] w-[100px]" />
            </div>
            <Skeleton className="h-[10px] w-[50px]" />
          </div>
        </ListItem>
      ))}
    </ListCard>
  );
}
