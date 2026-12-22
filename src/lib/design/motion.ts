// Motion helpers wired to the design spring + base timing. Use these — never call Easing.bezier(spring[0]…) directly.

import {
  Easing,
  LinearTransition,
  withSpring,
  withTiming,
  type EntryExitAnimationFunction,
  type WithSpringConfig,
} from "react-native-reanimated";
import { componentLayout, motion, spring, timings } from "@/lib/design/tokens";

// Pre-built Easing function based on the Apple-style cubic-bezier.
export const springEasing = Easing.bezier(
  spring[0],
  spring[1],
  spring[2],
  spring[3],
);

// Default duration for show/hide animations (matches lib.jsx 180ms).
export const baseAnimationDurationMs = timings.base;

// A face swapped into a control: out fast, then settling softly into place.
export const swapEasing = Easing.bezier(0.2, 0.8, 0.2, 1);

// Decelerating curve (easeOutQuint): leaves fast, lands soft. For TAP-driven travel; a finger release keeps a spring,
// because a gesture that ends in a fixed curve feels detached from the hand.
export const decelerateEasing = Easing.bezier(0.22, 1, 0.36, 1);

// Snappy press spring tuned to CASpringAnimation defaults — fast settle, no bounce.
export const pressSpring: WithSpringConfig = {
  damping: 22,
  stiffness: 320,
  mass: 0.35,
  overshootClamping: false,
};

// Toggle spring lets the thumb/indicator briefly overshoot before settling — iOS UISwitch feel.
export const toggleSpring: WithSpringConfig = {
  damping: 16,
  stiffness: 240,
  mass: 0.45,
};

const SURFACE_SPRING = { damping: 22, stiffness: 220, mass: 0.6 } as const;
// Surface entrance spring (menus, dialogs, panels, the header's orb swap) — moderate settle so content doesn't bounce visibly.
export const surfaceSpring: WithSpringConfig = SURFACE_SPRING;
// A list row changing place (pinned to the top, or back) settles on the same spring a surface enters with.
export const surfaceLayoutTransition = LinearTransition.springify()
  .damping(SURFACE_SPRING.damping)
  .stiffness(SURFACE_SPRING.stiffness)
  .mass(SURFACE_SPRING.mass);

// Glass under a finger: quick and a little springy (omega 16, damping ratio 0.6), as the system glass answers a press.
// A landing toast takes it too, so it swells once, like a press nobody made.
export const glassPressSpring: WithSpringConfig = {
  stiffness: 256,
  damping: 19.2,
  mass: 1,
};

// The glass following a pull: no bounce, slower for larger glass, which is heavier.
export function glassFollowSpring(durationMs: number): WithSpringConfig {
  return { duration: durationMs, dampingRatio: 1 };
}

// Let go, the glass swings back like gel.
export const glassReleaseSpring: WithSpringConfig = {
  duration: componentLayout.glassOrb.pull.releaseMs,
  dampingRatio: 1 - componentLayout.glassOrb.pull.releaseBounce,
};

// A control's part travelling to its new place (switch knob, segmented selection): omega 15, damping ratio 0.7.
export const lensTravelSpring: WithSpringConfig = {
  stiffness: 225,
  damping: 21,
  mass: 1,
};

// The same part under a dragging finger: stiff and without bounce (omega 40, critically damped).
export const lensDragSpring: WithSpringConfig = {
  stiffness: 1600,
  damping: 80,
  mass: 1,
};

// Sheet drag-back spring — softer than surfaceSpring so the finger-release snap-back feels weighty.
export const sheetSpring: WithSpringConfig = {
  damping: 18,
  stiffness: 200,
  mass: 0.55,
};

// Two controls trading one place (the header's profile orb and its capsule): the newcomer fades in while growing from
// just under full size on the surface spring, and the one leaving fades out shrinking the same way.
export const swapEntering: EntryExitAnimationFunction = () => {
  "worklet";
  return {
    initialValues: { opacity: 0, transform: [{ scale: motion.scaleSwapFrom }] },
    animations: {
      opacity: withTiming(1, { duration: timings.base }),
      transform: [{ scale: withSpring(1, SURFACE_SPRING) }],
    },
  };
};
export const swapExiting: EntryExitAnimationFunction = () => {
  "worklet";
  return {
    initialValues: { opacity: 1, transform: [{ scale: 1 }] },
    animations: {
      opacity: withTiming(0, { duration: timings.fast }),
      transform: [{ scale: withSpring(motion.scaleSwapFrom, SURFACE_SPRING) }],
    },
  };
};
