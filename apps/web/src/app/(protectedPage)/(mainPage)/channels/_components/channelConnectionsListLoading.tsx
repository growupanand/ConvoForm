import { Skeleton } from "@convoform/ui";

const SKELETON_ROWS = ["row-1", "row-2", "row-3"] as const;

/**
 * Skeleton loader for the ChannelConnectionsList component.
 * Renders placeholder rows matching the list layout.
 */
export function ChannelConnectionsListLoading() {
  return (
    <div className="space-y-4" aria-hidden="true">
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-9 w-40 rounded-md" />
      </div>
      <div className="space-y-2">
        {SKELETON_ROWS.map((row) => (
          <div
            key={row}
            className="flex items-center justify-between gap-4 rounded-lg border p-4"
          >
            <div className="flex items-center gap-4">
              <Skeleton className="size-8 rounded-full" />
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-3 w-32" />
              </div>
            </div>
            <Skeleton className="hidden h-8 w-[180px] rounded-md md:block" />
            <div className="flex items-center gap-3">
              <Skeleton className="h-5 w-14 rounded-full" />
              <Skeleton className="h-5 w-9 rounded-full" />
              <Skeleton className="size-7 rounded" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
