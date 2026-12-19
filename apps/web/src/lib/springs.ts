// Fluid Functionalism motion tokens mirrored for motion/react props.
// This is the source of truth for motion/react enters and exits. The
// transitions.dev values in lib/motion.ts and styles/transitions.css stay for
// the CSS keyframe / Radix data-state recipes; don't hand-write a duration for
// a new motion/react interaction — reach for a tier here.
//
// Each tier's value is the ENTER transition — a critically damped spring,
// except the largest tier which keeps a little bounce. Its `.exit` is the
// matching EXIT transition — a plain tween, no bounce, one tier quicker — so
// a dismissal reads as crisp and final rather than replaying the entrance in
// reverse.
//
//   transition={spring.fast}                              // enter
//   exit={{ opacity: 0, transition: spring.fast.exit }}   // leave
//
// The bigger the thing that moves, the slower the spring.
export const spring = {
  fast: {
    type: "spring" as const,
    duration: 0.08,
    bounce: 0,
    exit: { duration: 0.06 },
  },
  // Critically damped: same perceived speed as a bouncier tier, but lands
  // exactly with no overshoot — for short travel and panels/sheets that must
  // settle precisely (dropdowns, tabs, drawers, merged selection backgrounds).
  moderate: {
    type: "spring" as const,
    duration: 0.16,
    bounce: 0,
    exit: { duration: 0.12 },
  },
  slow: {
    type: "spring" as const,
    duration: 0.24,
    bounce: 0.12,
    exit: { duration: 0.16 },
  },
} as const;

// Fallback delay (ms) for deferred-unmount timers that guard an exit tween:
// popups keep their portal mounted until onAnimationComplete fires, but a
// throttled/background tab can stall the animation, so a timer force-unmounts
// after the tier's exit duration plus a safety buffer. Deriving it here keeps
// the timers in step with the tokens above.
export const exitFallbackMs = (tier: { exit: { duration: number } }) =>
  Math.round(tier.exit.duration * 1000) + 100;
