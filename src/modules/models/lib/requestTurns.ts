// Requests that leave one at a time, a frame apart. Each one is signed on the JS thread, so a whole catalogue asked for
// at once held it for a third of a second, with the picker's sheet waiting behind it.

import { REQUEST_TURN_MS } from "@/modules/models/constants";

let waiting: readonly (() => void)[] = [];
let isTurnTaken = false;

function takeTurn(): void {
  isTurnTaken = true;
  setTimeout(() => {
    isTurnTaken = false;
    const [leave, ...rest] = waiting;
    waiting = rest;
    if (leave === undefined) return;
    takeTurn();
    leave();
  }, REQUEST_TURN_MS);
}

// Resolves at once when no request has just left, otherwise after the ones ahead.
export function nextRequestTurn(): Promise<void> {
  if (!isTurnTaken) {
    takeTurn();
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    waiting = [...waiting, resolve];
  });
}
