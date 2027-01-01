"use client";

import { QueryTable } from "@/components/queryComponents/table/queryTable";
import { api } from "@/trpc/react";
import { Button } from "@convoform/ui";
import { X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { ConversationsTable } from "./data-table/conversationsTable";
import {
  type ResponsesFilter,
  describeResponsesFilter,
  getResponsesTableHref,
  matchesResponsesFilter,
  parseResponsesFilter,
} from "./responsesFilter";

type Props = {
  formId: string;
};

export function AllConversationsTable({ formId }: Readonly<Props>) {
  const searchParams = useSearchParams();
  const filter = useMemo(
    () => parseResponsesFilter(searchParams),
    [searchParams],
  );
  const query = api.conversation.getFormResponsesData.useQuery({
    formId,
  });

  return (
    <QueryTable
      query={query}
      successComponent={(data) => {
        const shown = filter
          ? data.filter((item) => matchesResponsesFilter(item, filter))
          : data;

        return (
          <>
            {filter && (
              <ActiveFilter
                formId={formId}
                filter={filter}
                count={shown.length}
              />
            )}
            {shown.length > 0 && (
              <ConversationsTable
                // Starts at the first page again when the filter changes.
                key={searchParams.toString()}
                data={shown.map((item) => ({
                  ...item,
                  transcript: item.transcript || [],
                }))}
              />
            )}
          </>
        );
      }}
      loadingComponent={<ConversationsTable.Skeleton />}
      emptyComponent={<ConversationsTable.Empty formId={formId} />}
    />
  );
}

function ActiveFilter({
  formId,
  filter,
  count,
}: {
  formId: string;
  filter: ResponsesFilter;
  count: number;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-3">
      <p>
        <span className="font-medium">{describeResponsesFilter(filter)}</span>
        <span className="text-muted-foreground">
          {" "}
          ({count === 1 ? "1 response" : `${count} responses`})
        </span>
      </p>
      <Button asChild size="sm" variant="outline">
        <Link href={getResponsesTableHref(formId)}>
          <X aria-hidden="true" className="mr-1 size-4" />
          Show all responses
        </Link>
      </Button>
    </div>
  );
}
