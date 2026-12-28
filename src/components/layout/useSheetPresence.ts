// A sheet's coming and going: the window it is presented in, and the card and scrim that enter and leave together.

import { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard } from "react-native";
import {
  Easing,
  ReduceMotion,
  runOnJS,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { timingsNamed } from "@/lib/design/tokens";

export interface SheetPresenceOptions {
  isOpen: boolean;
  // The card fades in place instead of sliding.
  isFading: boolean;
  // How far down the closed card sits.
  offscreen: number;
  // Runs as each opening starts, before anything moves.
  onOpening: () => void;
  onRestChange?: (isAtRest: boolean) => void;
}

export interface SheetPresence {
  // True through the exit animation, so the children do not flicker out before it ends.
  isMounted: boolean;
  // The card's rest offset: 0 open, `offscreen` closed.
  translateY: SharedValue<number>;
  cardOpacity: SharedValue<number>;
  scrimProgress: SharedValue<number>;
  handleShow: () => void;
}

// Even under Reduce Motion, where a fade is what stands in for the motion.
const FADE = {
  duration: timingsNamed.sheetSlide,
  reduceMotion: ReduceMotion.Never,
};

export function useSheetPresence({
  isOpen,
  isFading,
  offscreen,
  onOpening,
  onRestChange,
}: SheetPresenceOptions): SheetPresence {
  const translateY = useSharedValue<number>(offscreen);
  const cardOpacity = useSharedValue<number>(1);
  const scrimProgress = useSharedValue<number>(0);
  const [isMounted, setIsMounted] = useState<boolean>(isOpen);
  // The rows and the window take a while to come up: the entrance waits for them, or most of it would go unseen.
  // A ref, since a window that has gone can still report through the last render's callback.
  const windowRef = useRef<"gone" | "coming" | "shown">(isOpen ? "coming" : "gone");
  const isOpenRef = useRef<boolean>(isOpen);
  // Written while rendering: an exit that ends between a reopening and its effect must already see it.
  const latestIsOpenRef = useRef<boolean>(isOpen);
  latestIsOpenRef.current = isOpen;
  // JS bridges for the worklets — Reanimated callbacks can't call React setters directly.
  const leave = useCallback((): void => {
    // Reopened while this was on its way from the UI thread.
    if (latestIsOpenRef.current) return;
    windowRef.current = "gone";
    setIsMounted(false);
    onRestChange?.(false);
  }, [onRestChange]);
  const rest = useCallback((): void => onRestChange?.(true), [onRestChange]);
  const arrive = (): void => {
    const handleArrived = (isFinished?: boolean): void => {
      "worklet";
      if (isFinished) runOnJS(rest)();
    };
    scrimProgress.value = withTiming(1, FADE);
    if (isFading) {
      cardOpacity.value = withTiming(1, FADE, handleArrived);
      return;
    }
    translateY.value = withTiming(
      0,
      { duration: timingsNamed.sheetSlide, easing: Easing.out(Easing.cubic) },
      handleArrived,
    );
  };
  const handleShow = (): void => {
    if (windowRef.current === "gone") return;
    windowRef.current = "shown";
    if (isOpen) arrive();
  };
  useEffect(() => {
    // Close a field's keyboard while it is still on screen: torn down with the Modal's window, it hid without the
    // keyboard state hearing it, so the page kept laying out for a keyboard that was gone (text under the composer).
    if (isOpenRef.current && !isOpen) Keyboard.dismiss();
    isOpenRef.current = isOpen;
    if (isOpen) {
      setIsMounted(true);
      onOpening();
      // Reopened while still on its way out: its window never left.
      if (windowRef.current === "shown") {
        arrive();
        return;
      }
      windowRef.current = "coming";
      // Setting them also stops an exit still running, whose end would take the new window down.
      translateY.value = isFading ? 0 : offscreen;
      cardOpacity.value = isFading ? 0 : 1;
      scrimProgress.value = 0;
      return;
    }
    const handleLeft = (isFinished?: boolean): void => {
      "worklet";
      if (isFinished) runOnJS(leave)();
    };
    scrimProgress.value = withTiming(0, FADE);
    if (isFading) {
      cardOpacity.value = withTiming(0, FADE, handleLeft);
      return;
    }
    translateY.value = withTiming(
      offscreen,
      { duration: timingsNamed.sheetSlide, easing: Easing.in(Easing.cubic) },
      handleLeft,
    );
    // Read when the sheet opens or closes; a rotation while open keeps the detent the sheet sits at.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);
  return { isMounted, translateY, cardOpacity, scrimProgress, handleShow };
}
