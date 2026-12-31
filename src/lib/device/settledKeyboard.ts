// The keyboard on screen, for layout that follows it at rest. keyboard-controller says a move is over only when its own
// tracking view moved too, so a move it announced and never closed is taken as done here.

import { useEffect, useSyncExternalStore } from "react";
import { KeyboardController, KeyboardEvents, type KeyboardEventData } from "react-native-keyboard-controller";
import { keyboardOverlap } from "@/lib/device/keyboardOverlap";
import { gapBelowWindow, subscribeToWindow } from "@/lib/device/windowFold";

// How far past the announced duration the closing event may come. iOS announces 250 ms, but the library closes the move
// when the keyboard's spring has settled: 600 ms for UIKit's usual one (mass 3, stiffness 1000, damping 500).
export const LOST_SETTLE_GRACE_MS = 600;
// The worklet events carry the announced height in single precision, the ones here in double.
const SAME_HEIGHT_TOLERANCE = 0.5;

export interface SettledKeyboard {
  isVisible: boolean;
  // How much of the window it covers; 0 while the keyboard is down.
  height: number;
}

const settledAt = (height: number): SettledKeyboard => ({ isVisible: height > 0, height });

const listeners = new Set<() => void>();
let settled: SettledKeyboard = settledAt(KeyboardController.isVisible() ? KeyboardController.state().height : 0);
// Where the last announced move ends; the settled height once it has.
let expectedHeight = settled.height;
let lostTimer: ReturnType<typeof setTimeout> | undefined;

function settle(height: number): void {
  clearTimeout(lostTimer);
  lostTimer = undefined;
  expectedHeight = height;
  // The same object for the same height, so only a real change renders; the listeners hear of every settle.
  if (height !== settled.height) settled = settledAt(height);
  listeners.forEach((listener) => listener());
}

function awaitSettle({ height, duration }: KeyboardEventData): void {
  clearTimeout(lostTimer);
  expectedHeight = height;
  lostTimer = setTimeout(() => settle(height), duration + LOST_SETTLE_GRACE_MS);
}

// Held for the app's life, as the library holds its own.
KeyboardEvents.addListener("keyboardWillShow", awaitSettle);
KeyboardEvents.addListener("keyboardWillHide", awaitSettle);
KeyboardEvents.addListener("keyboardDidShow", (e) => settle(e.height));
KeyboardEvents.addListener("keyboardDidHide", () => settle(0));

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return (): void => {
    listeners.delete(listener);
  };
}

// `settled` as this window sees it, kept while neither changes so a selector may return it whole.
let covering: SettledKeyboard = settled;
function inWindow(): SettledKeyboard {
  const height = keyboardOverlap(settled.height, gapBelowWindow());
  if (covering.isVisible !== settled.isVisible || covering.height !== height) covering = { isVisible: settled.isVisible, height };
  return covering;
}

// A window that moves over the display is covered by more or less of a keyboard that stays put.
function subscribeInWindow(listener: () => void): () => void {
  const release = [subscribe(listener), subscribeToWindow(listener)];
  return (): void => release.forEach((leave) => leave());
}

export function useSettledKeyboard<Value>(select: (keyboard: SettledKeyboard) => Value): Value {
  return useSyncExternalStore(subscribeInWindow, () => select(inWindow()));
}

// Runs on mount and each time a move ends, at the height it already had too: a move that lost its end leaves whatever
// followed it halfway. The height is the keyboard's own, as its events carry it. Nothing renders.
export function useKeyboardSettled(onSettle: (height: number) => void): void {
  useEffect(() => {
    const notify = (): void => onSettle(settled.height);
    notify();
    return subscribe(notify);
  }, [onSettle]);
}

// On screen, or announced and on its way up.
export function isKeyboardUpOrComing(): boolean {
  return settled.isVisible || expectedHeight > 0;
}

// Nothing on screen and no move under way, a hide announced before its show had settled included.
export function isKeyboardDownAtRest(): boolean {
  return !settled.isVisible && lostTimer === undefined;
}

// Whether a settle still speaks for the keyboard: not once a move to another height has begun. Null, none was seen yet.
export function isSettleCurrent(settledHeight: number, announcedHeight: number | null): boolean {
  return announcedHeight === null || Math.abs(announcedHeight - settledHeight) < SAME_HEIGHT_TOLERANCE;
}
