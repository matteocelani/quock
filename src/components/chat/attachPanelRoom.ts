// How tall the + panel may grow: a tall composer (an edit, its files, the keyboard) leaves it little, and what ran under
// the header could not be read or reached. Where the keyboard leaves no room for the panel, the keyboard goes.

import { useEffect, useRef } from "react";
import { Keyboard } from "react-native";
import { componentLayout } from "@/lib/design/tokens";

const PANEL = componentLayout.attachPanel;
// The least worth showing: the row of sources with the panel's own padding.
const MIN_HEIGHT = PANEL.tileHeight + 2 * PANEL.pad;

export interface AttachPanelSpace {
  windowHeight: number;
  // Where the header's controls end.
  headerBottom: number;
  // All that stands between the header and the composer's foot beside the panel, gaps included.
  stack: number;
  // Under the card with the keyboard down, and with it up; the second is 0 while it is down.
  resting: number;
  keyboard: number;
}

export interface AttachPanelRoom {
  height: number;
  isKeyboardInTheWay: boolean;
}

export function attachPanelRoom({ windowHeight, headerBottom, stack, resting, keyboard }: AttachPanelSpace): AttachPanelRoom {
  const over = (foot: number): number => Math.max(0, windowHeight - headerBottom - stack - foot);
  const isKeyboardInTheWay = keyboard > 0 && over(keyboard) < MIN_HEIGHT;
  return { height: over(keyboard > 0 && !isKeyboardInTheWay ? keyboard : resting), isKeyboardInTheWay };
}

interface KeyboardGivesWayArgs {
  isOpen: boolean;
  isInTheWay: boolean;
  isKeyboardUp: boolean;
  onClose: () => void;
}

// The one asked for last stays: opening the panel puts the keyboard away, and a tap in the field closes the panel.
export function useKeyboardGivesWay({ isOpen, isInTheWay, isKeyboardUp, onClose }: KeyboardGivesWayArgs): void {
  const wasOpenRef = useRef<boolean>(false);
  const isLeavingRef = useRef<boolean>(false);
  useEffect(() => {
    const isOpening = isOpen && !wasOpenRef.current;
    wasOpenRef.current = isOpen;
    if (!isOpen || !isKeyboardUp) isLeavingRef.current = false;
    if (!isOpen || !isInTheWay || isLeavingRef.current) return;
    if (isOpening) {
      isLeavingRef.current = true;
      Keyboard.dismiss();
    } else onClose();
  }, [isInTheWay, isKeyboardUp, isOpen, onClose]);
}
