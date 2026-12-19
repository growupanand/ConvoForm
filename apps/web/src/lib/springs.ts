// Fluid Functionalism motion tokens mirrored for motion/react props.
// This is the source of truth for motion/react enters and exits. The
// transitions.dev values in lib/motion.ts and styles/transitions.css stay for
// the CSS keyframe / Radix data-state recipes; don't hand-write a duration for
// a new motion/react interaction — reach for a tier here.
//
// The tier below is the ENTER transition used by fluid hover. Its `.exit` is
// the matching EXIT transition — a plain tween, no bounce, one tier quicker —
// so a dismissal reads as crisp and final rather than replaying the entrance
// in reverse.
//
//   transition={spring.fast}                              // enter
//   exit={{ opacity: 0, transition: spring.fast.exit }}   // leave
//
// Additional tiers (moderate for panels/sheets, slow for large surfaces) land
// together with the motion/react migration that consumes them.
export const spring = {
  fast: {
    type: "spring" as const,
    duration: 0.08,
    bounce: 0,
    exit: { duration: 0.06 },
  },
} as const;
