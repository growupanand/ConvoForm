import { Card } from "@convoform/ui";

type Props = {
  title: string;
  /** Sits beside the title, for example a legend. */
  aside?: React.ReactNode;
  children: React.ReactNode;
};

export function DashboardCard({ title, aside, children }: Props) {
  return (
    <Card noShadow className="min-w-0 p-4 sm:px-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <h2 className="font-medium text-lg tracking-tight">{title}</h2>
        {aside}
      </div>
      {children}
    </Card>
  );
}
