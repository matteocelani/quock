// Whether a download is really moving. One queued behind another still gets a few bytes now and then, so it is judged
// by whole steps, and it takes a quicker step to start moving than to go on: the line under it must not flip back and forth.

import {
  PACE_RESTART_WINDOW_MS,
  PACE_STEP_BYTES,
  PACE_WINDOW_MS,
} from "@/modules/models/constants";

export interface DownloadPace {
  isMoving: boolean;
  // When the last whole step was in, and the count it was in at.
  steppedAt: number;
  steppedCompleted: number;
}

export function startPace(completed: number, now: number): DownloadPace {
  return { isMoving: true, steppedAt: now, steppedCompleted: completed };
}

// The same object until another whole step is in.
export function nextPace(pace: DownloadPace, completed: number, now: number): DownloadPace {
  const step = completed - pace.steppedCompleted;
  if (Math.abs(step) < PACE_STEP_BYTES) return pace;
  // Files were lost and come down again: steps are counted from here, or none would be in until the old count is passed.
  if (step < 0) return { ...pace, steppedAt: now, steppedCompleted: completed };
  const limit = pace.isMoving ? PACE_WINDOW_MS : PACE_RESTART_WINDOW_MS;
  return { isMoving: now - pace.steppedAt <= limit, steppedAt: now, steppedCompleted: completed };
}

export function isMoving(pace: DownloadPace, now: number): boolean {
  return pace.isMoving && now - pace.steppedAt <= PACE_WINDOW_MS;
}
