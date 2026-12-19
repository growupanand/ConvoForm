import { Skeleton } from "@convoform/ui";

export default function FormListLoading() {
  return (
    <div className="divide-border grid divide-y" aria-hidden="true">
      <FormsListSkeleton />
      <FormsListSkeleton />
      <FormsListSkeleton />
    </div>
  );
}

const FormsListSkeleton = () => (
  <div className="flex h-12 items-center justify-between px-2">
    <Skeleton className="h-4 w-[160px]" />
    <div className="flex items-center gap-3">
      <Skeleton className="size-4 rounded-full" />
      <Skeleton className="size-8 rounded-md" />
    </div>
  </div>
);
