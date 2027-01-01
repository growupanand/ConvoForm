import { Card } from "@convoform/ui";

type Props = {
  title: string;
  description?: string;
  /** Sits beside the title, for example a legend. */
  aside?: React.ReactNode;
  children: React.ReactNode;
};

export function AnalyticsSection({
  title,
  description,
  aside,
  children,
}: Props) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <div>
          <h3 className="font-medium text-lg tracking-tight">{title}</h3>
          {description && (
            <p className="text-muted-foreground wrap-anywhere">{description}</p>
          )}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Stands in for a section, so that it keeps its place on the page. */
export function NothingInPeriod({ title }: { title: string }) {
  return (
    <AnalyticsSection title={title}>
      <Card noShadow className="p-4 text-muted-foreground sm:px-5">
        No responses in this period.
      </Card>
    </AnalyticsSection>
  );
}
