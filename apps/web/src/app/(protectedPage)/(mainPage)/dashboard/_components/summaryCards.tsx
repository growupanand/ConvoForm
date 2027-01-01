import type { Dashboard } from "@convoform/api";
import { Card, Skeleton } from "@convoform/ui";

import { PopInNumber } from "@/components/common/popInNumber";
import { formatDuration } from "@/lib/utils";
import { describeBefore, getFinishRate } from "./dashboard.utils";

const GRID = "grid grid-cols-2 gap-4 lg:grid-cols-4";
const CARD = "min-w-0 p-4 sm:px-5";

type Metric = {
  label: string;
  value: string;
  note: string;
};

export function SummaryCards({ dashboard }: { dashboard: Dashboard }) {
  return (
    <dl className={GRID}>
      {getMetrics(dashboard).map(({ label, value, note }) => (
        <Card key={label} noShadow className={CARD}>
          <dt className="text-sm">{label}</dt>
          <dd className="my-1 font-semibold text-2xl tracking-tight">
            <PopInNumber value={value} />
          </dd>
          <dd className="text-muted-foreground text-sm">{note}</dd>
        </Card>
      ))}
    </dl>
  );
}

function getMetrics({ range, current, previous }: Dashboard): Metric[] {
  const currentRate = getFinishRate(current);
  const previousRate = getFinishRate(previous);

  return [
    {
      label: "Started",
      value: String(current.startedCount),
      note: describeBefore(String(previous.startedCount), range),
    },
    {
      label: "Finished",
      value: String(current.finishedCount),
      note: describeBefore(String(previous.finishedCount), range),
    },
    {
      label: "Finish rate",
      value: currentRate === null ? "–" : `${currentRate}%`,
      note: describeBefore(
        previousRate === null ? null : `${previousRate}%`,
        range,
      ),
    },
    {
      label: "Usual time to finish",
      value: formatFinishTime(current.medianFinishTimeMs) ?? "–",
      note: describeBefore(
        formatFinishTime(previous.medianFinishTimeMs),
        range,
      ),
    },
  ];
}

/** Same four cards and heights as above, before the numbers arrive. */
export function SummaryCardsSkeleton() {
  return (
    <div className={GRID}>
      {["Started", "Finished", "Finish rate", "Usual time to finish"].map(
        (label) => (
          <Card key={label} noShadow className={CARD}>
            <p className="text-sm">{label}</p>
            <Skeleton className="my-1 h-8 w-20" />
            <Skeleton className="h-5 w-32 max-w-full" />
          </Card>
        ),
      )}
    </div>
  );
}

function formatFinishTime(milliseconds: number | null) {
  return milliseconds === null ? null : formatDuration(milliseconds, true);
}
