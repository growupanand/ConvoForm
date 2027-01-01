"use client";

import { Skeleton } from "@convoform/ui";
import Link from "next/link";

import { ConversationStatusBadge } from "@/components/StatusBadge";
import { FluidHoverList } from "@/components/common/fluidHoverList";
import { ListItem } from "@/components/common/listItem";
import { SkeletonSwap } from "@/components/common/skeletonSwap";
import { timeAgo } from "@/lib/utils";
import { api } from "@/trpc/react";
import { useFormLook } from "./formLook";

/** The name a conversation keeps until the respondent finishes the form. */
const UNNAMED_CONVERSATION = "New Conversation";

export function RecentResponses({ take }: Readonly<{ take: number }>) {
  const getLook = useFormLook();
  const { data, isLoading } = api.conversation.getRecentResponses.useQuery({
    take,
  });

  return (
    <SkeletonSwap
      isLoading={isLoading}
      skeleton={<RecentResponsesSkeleton rows={take} />}
    >
      <FluidHoverList className="grid divide-y">
        {data?.map((response, index) => {
          const formLabel =
            getLook(response.formId)?.label ?? response.form.name;
          const hasName = response.name !== UNNAMED_CONVERSATION;
          return (
            <ListItem key={response.id} index={index}>
              <Link
                href={`/forms/${response.formId}/conversations/${response.id}`}
                className="flex items-center justify-between gap-4 py-1"
              >
                <span className="grid min-w-0">
                  <span className="truncate">
                    {hasName ? response.name : formLabel}
                  </span>
                  <span className="truncate text-muted-foreground text-xs">
                    {timeAgo(response.createdAt)}
                    {hasName && `, ${formLabel}`}
                  </span>
                </span>
                <span className="shrink-0">
                  <ConversationStatusBadge conversation={response} />
                </span>
              </Link>
            </ListItem>
          );
        })}
      </FluidHoverList>
    </SkeletonSwap>
  );
}

export function RecentResponsesSkeleton({ rows }: { rows: number }) {
  return (
    <div className="grid divide-y">
      {Array.from({ length: rows }, (_, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: placeholders never change order
        <div key={index} className="px-2 py-2">
          <Skeleton className="h-10" />
        </div>
      ))}
    </div>
  );
}
