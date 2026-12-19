import { SkeletonSwap } from "@/components/common/skeletonSwap";
import { Button } from "@convoform/ui";
import type { UseQueryResult } from "@tanstack/react-query";

import Spinner from "../common/spinner";

type Props<TData, TError> = {
  query: UseQueryResult<TData, TError>;
  loadingComponent?: React.ReactNode;
  errorComponent?: (refetch: () => void) => React.ReactNode;
  children: (data: TData) => React.ReactNode;
};

export function QueryComponent<TData, TError>({
  query,
  loadingComponent,
  errorComponent,
  children,
}: Props<TData, TError>) {
  const { isPending, isError, data, refetch } = query;

  if (isError) {
    return (
      errorComponent?.(refetch) ?? (
        <div>
          Something went wrong <Button onClick={() => refetch()}>Retry</Button>
        </div>
      )
    );
  }

  return (
    <SkeletonSwap
      isLoading={isPending}
      skeleton={loadingComponent ?? <Spinner />}
    >
      {data ? children?.(data) : null}
    </SkeletonSwap>
  );
}
