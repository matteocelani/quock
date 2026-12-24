// Where a dragged control part goes when let go: the way it was flicked if it was let go fast enough, otherwise the
// side it was dragged nearer to. Pure, so the release can be checked without a gesture.

import { componentLayout } from "@/lib/design/tokens";

const LENS = componentLayout.controlLens;

export interface TrailPoint {
  x: number;
  t: number;
}

// Only the last few moments of a drag tell how fast the finger left.
export function trimTrail(
  trail: readonly TrailPoint[],
  now: number,
): TrailPoint[] {
  const recent = trail.filter((p) => now - p.t <= LENS.flickWindowMs);
  return recent.length >= 2 ? recent : trail.slice(-2);
}

// Points per millisecond over the trail; zero when it is too short or too old to read.
export function flickSpeed(trail: readonly TrailPoint[]): number {
  const first = trail[0];
  const last = trail[trail.length - 1];
  if (first === undefined || last === undefined) return 0;
  const span = last.t - first.t;
  return span > 0 && span <= LENS.flickMaxSpanMs
    ? (last.x - first.x) / span
    : 0;
}

// `position` runs 0 to 1 along the control; the answer is whether it rests at the far end.
export function isReleasedOn(position: number, speed: number): boolean {
  if (Math.abs(speed) >= LENS.flickSpeed) return speed > 0;
  return position > LENS.snapAt;
}
