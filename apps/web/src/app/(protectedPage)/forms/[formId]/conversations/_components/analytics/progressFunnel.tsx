import type { FormAnalytics } from "@convoform/api";
import { Card } from "@convoform/ui";

import { cn } from "@/lib/utils";
import { getFunnelSteps } from "./analytics.utils";
import { AnalyticsSection } from "./analyticsSection";

/** Lighter with every step, in the color that means "answered" elsewhere. */
const STEP_COLORS = ["fill-brand-600", "fill-brand-500", "fill-brand-400"];

/** How many of the people who started get to each step. */
export function ProgressFunnel({ analytics }: { analytics: FormAnalytics }) {
  const steps = getFunnelSteps(analytics);

  return (
    <AnalyticsSection title="How far people get">
      <Card noShadow className="p-4 sm:px-5">
        <ol className="grid grid-cols-3">
          {steps.map((step, index) => (
            <li
              key={step.label}
              className={cn(
                "flex min-w-0 flex-col",
                index > 0 && "border-l pl-3 sm:pl-5",
              )}
            >
              <p className="text-sm">{step.label}</p>
              <p className="my-1 font-semibold text-2xl tabular-nums tracking-tight">
                {step.count}
              </p>
              <p className="text-muted-foreground text-sm">{step.note}</p>
            </li>
          ))}
        </ol>
        <div aria-hidden="true" className="mt-4 grid h-36 grid-cols-3">
          {steps.map((step, index) => (
            <FunnelPart
              key={step.label}
              from={step.share}
              to={(steps[index + 1] ?? step).share}
              className={STEP_COLORS[index]}
            />
          ))}
        </div>
      </Card>
    </AnalyticsSection>
  );
}

/**
 * Narrows from this step's share to the next one's, around the middle line.
 * Shares are 0 to 1. The shape stretches with its column.
 */
function FunnelPart({
  from,
  to,
  className,
}: {
  from: number;
  to: number;
  className?: string;
}) {
  // Even without people a thin line shows where the funnel goes on.
  const [left, right] = [from, to].map((share) => Math.max(1, share * 100));
  const top = (height = 1) => 50 - height / 2;
  const bottom = (height = 1) => 50 + height / 2;

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="size-full"
      role="presentation"
    >
      <path
        className={className}
        d={`M0,${top(left)}C55,${top(left)} 45,${top(right)} 100,${top(right)}V${bottom(right)}C45,${bottom(right)} 55,${bottom(left)} 0,${bottom(left)}Z`}
      />
    </svg>
  );
}
