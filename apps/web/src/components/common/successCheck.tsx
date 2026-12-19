import { cn } from "@/lib/utils";

type Props = {
  className?: string;
  iconClassName?: string;
  strokeWidth?: number;
};

/**
 * transitions.dev "success check" recipe (`.t-success-check` in transitions.css).
 * Mount when the success state appears — CSS runs fade, rotate, blur, Y-bob and
 * the checkmark stroke draw. The path length (22.63) is calibrated to the CSS
 * `stroke-dasharray: 24`.
 */
export function SuccessCheck({
  className,
  iconClassName,
  strokeWidth = 2.5,
}: Props) {
  return (
    <span
      className={cn("t-success-check", className)}
      data-state="in"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={cn("size-full", iconClassName)}
        aria-hidden="true"
      >
        {/* Reversed Lucide Check path so the stroke draws left-to-right. */}
        <path d="M4 12l5 5L20 6" />
      </svg>
    </span>
  );
}
