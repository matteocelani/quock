import { KEYBOARD_FLICK_VELOCITY } from "@/modules/chat/constants";

// Whether a drag on the thread was let go as a downward flick. iOS reports the content's velocity (negative while the
// finger moves down), Android the finger's.
export function isDownwardFlick(velocityY: number | undefined, isContentVelocity: boolean): boolean {
  if (velocityY === undefined) return false;
  return (isContentVelocity ? -velocityY : velocityY) >= KEYBOARD_FLICK_VELOCITY;
}
