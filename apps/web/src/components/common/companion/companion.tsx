import { cn } from "@/lib/utils";
import "./companion.css";

/** Change this one line to rename the character everywhere. */
export const COMPANION_NAME = "Pip";

export type CompanionMood = "idle" | "thinking" | "talking" | "happy";

/**
 * The ConvoForm character. It is built from the two bars of the logo: the upper
 * one asks and has the eyes, the lower one answers. It is not the logo, so it
 * may move; the logo itself never does. Plain SVG with no marketing styles, so
 * the app can use it too. See `brand/README.md`.
 *
 * Set `--look-x` and `--look-y` (about -3 to 3) on any parent to aim the eyes.
 */
export function Companion({
  mood = "idle",
  size = 40,
  onDark = false,
  className,
}: {
  mood?: CompanionMood;
  size?: number;
  onDark?: boolean;
  className?: string;
}) {
  const eye = onDark ? "#0b0d12" : "#ffffff";

  return (
    <svg
      viewBox="0 0 64 50"
      width={size}
      height={(size * 50) / 64}
      aria-hidden="true"
      data-mood={mood}
      className={cn("companion shrink-0", className)}
    >
      <g className="companion__head">
        <rect
          x="2"
          y="2"
          width="47"
          height="24"
          rx="12"
          fill={onDark ? "#d5dae3" : "#1b2130"}
        />
        <g className="companion__face">
          {mood === "happy" ? (
            <g
              fill="none"
              stroke={eye}
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M16 15.5q3-4.5 6 0" />
              <path d="M29 15.5q3-4.5 6 0" />
            </g>
          ) : (
            <g fill={eye}>
              <rect
                className="companion__eye"
                x="17"
                y="9.5"
                width="4.4"
                height="9"
                rx="2.2"
              />
              <rect
                className="companion__eye"
                x="29.6"
                y="9.5"
                width="4.4"
                height="9"
                rx="2.2"
              />
            </g>
          )}
        </g>
      </g>
      <g className="companion__body">
        <rect
          x="15"
          y="30"
          width="47"
          height="18"
          rx="9"
          fill={onDark ? "#4f83f5" : "#2563eb"}
        />
        {mood === "thinking" ? (
          <g fill="#ffffff">
            <circle className="companion__dot" cx="30" cy="39" r="2.3" />
            <circle className="companion__dot" cx="38.5" cy="39" r="2.3" />
            <circle className="companion__dot" cx="47" cy="39" r="2.3" />
          </g>
        ) : null}
      </g>
    </svg>
  );
}
