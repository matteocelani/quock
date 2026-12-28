// Requests that leave one at a time, a frame apart. Each one is signed on the JS thread, so a whole catalogue asked for
// at once held it for a third of a second, with the picker's sheet waiting behind it.

import { REQUEST_TURN_MS } from "@/modules/models/constants";

let lastTurn: Promise<void> = Promise.resolve();

export function nextRequestTurn(): Promise<void> {
  lastTurn = lastTurn.then(
    () => new Promise<void>((resolve) => setTimeout(resolve, REQUEST_TURN_MS)),
  );
  return lastTurn;
}
