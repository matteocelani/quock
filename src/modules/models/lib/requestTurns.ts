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

function abortError(): Error {
  const error = new Error("The request was dropped before its turn");
  error.name = "AbortError";
  return error;
}

// Resolves at once when no request has just left, otherwise after the ones ahead; rejects when aborted while waiting.
export function nextRequestTurn(signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.reject(abortError());
  if (!isTurnTaken) {
    takeTurn();
    return Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    const drop = (): void => {
      waiting = waiting.filter((other) => other !== leave);
      reject(abortError());
    };
    const leave = (): void => {
      signal.removeEventListener("abort", drop);
      resolve();
    };
    signal.addEventListener("abort", drop, { once: true });
    waiting = [...waiting, leave];
  });
}
