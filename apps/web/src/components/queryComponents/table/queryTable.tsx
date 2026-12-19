import { SkeletonSwap } from "@/components/common/skeletonSwap";
import type { UseQueryResult } from "@tanstack/react-query";

import { TableComponentLoading, TableEmpty, TableError } from "./table";

type PropsBase<TData, TError> = {
  query: UseQueryResult<TData, TError>;
  emptyComponent?: React.ReactNode;
  loadingComponent?: React.ReactNode;
  errorComponent?: React.ReactNode;
};

type PropsSuccessWithParsedData<TData, PData> = {
  getTableData: (data: TData) => PData;
  successComponent: (data: PData) => React.ReactNode;
};

type PropsSuccess<TData> = {
  getTableData?: undefined;
  successComponent: (data: TData) => React.ReactNode;
};

type Props<TData, TError, PData> = PropsBase<TData, TError> &
  (PropsSuccessWithParsedData<TData, PData> | PropsSuccess<TData>);

export function QueryTable<TData, TError, PData>(
  props: Props<TData, TError, PData>,
) {
  const { query } = props;

  if (query.isError) {
    return props.errorComponent ?? <TableError onRetry={query.refetch} />;
  }

  let content: React.ReactNode = null;

  if (query.isSuccess) {
    if (
      query.data === null ||
      (Array.isArray(query.data) && query.data.length === 0)
    ) {
      content = props.emptyComponent ?? <TableEmpty />;
    } else if (props.getTableData) {
      content = props.successComponent(props.getTableData(query.data));
    } else {
      content = props.successComponent(query.data);
    }
  }

  return (
    <SkeletonSwap
      isLoading={query.isLoading}
      skeleton={props.loadingComponent ?? <TableComponentLoading />}
    >
      {content}
    </SkeletonSwap>
  );
}
