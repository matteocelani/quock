// Press and pull for the glass recipe (Android, iOS before 26), which the system glass does by itself: the glass swells
// under the finger, follows a drag a little way, stretched like gel, and swings back when let go.

import { useCallback, useEffect, useRef } from "react";
import type {
  GestureResponderEvent,
  LayoutChangeEvent,
  View,
} from "react-native";
import {
  useReducedMotion,
  useSharedValue,
  withSpring,
  type SharedValue,
  type WithSpringConfig,
} from "react-native-reanimated";
import {
  glassFollowSpring,
  glassPressSpring,
  glassReleaseSpring,
} from "@/lib/design/motion";
import {
  GLASS_AT_REST,
  glassFollowMs,
  glassPressScale,
  glassPull,
  type GlassPull,
} from "@/lib/geometry/glassPull";

export interface GlassPullHandle {
  ref: React.RefObject<View | null>;
  onLayout: (e: LayoutChangeEvent) => void;
  onTouchStart: (e: GestureResponderEvent) => void;
  onTouchMove: (e: GestureResponderEvent) => void;
  onTouchEnd: (e: GestureResponderEvent) => void;
  onTouchCancel: () => void;
  // 1 while a finger holds the glass: the swell lasts the whole hold, past where a press would end.
  held: SharedValue<number>;
  // Where the glass is pulled to, its stretch, and how far a press swells it at this size.
  pullX: SharedValue<number>;
  pullY: SharedValue<number>;
  stretchX: SharedValue<number>;
  stretchY: SharedValue<number>;
  pressScale: SharedValue<number>;
}

interface Hold {
  id: string;
  x: number;
  y: number;
  landed: { x: number; y: number } | null;
}

export function useGlassPull(isEnabled: boolean): GlassPullHandle {
  const ref = useRef<View>(null);
  const size = useRef({ width: 0, height: 0 });
  // The holding finger: its id, its first page point, and where it landed inside the glass once measured. A new
  // object per touch, so a late measure of an earlier touch is told apart and dropped.
  const hold = useRef<Hold | null>(null);
  const held = useSharedValue(0);
  const pullX = useSharedValue(GLASS_AT_REST.x);
  const pullY = useSharedValue(GLASS_AT_REST.y);
  const stretchX = useSharedValue(GLASS_AT_REST.scaleX);
  const stretchY = useSharedValue(GLASS_AT_REST.scaleY);
  const pressScale = useSharedValue(1);
  // Under Reduce Motion the glass stays where it is.
  const isReduced = useReducedMotion();
  const isActive = isEnabled && !isReduced;
  const moveTo = useCallback(
    (target: GlassPull, config: WithSpringConfig): void => {
      pullX.value = withSpring(target.x, config);
      pullY.value = withSpring(target.y, config);
      stretchX.value = withSpring(target.scaleX, config);
      stretchY.value = withSpring(target.scaleY, config);
    },
    [pullX, pullY, stretchX, stretchY],
  );
  const onLayout = useCallback(
    (e: LayoutChangeEvent): void => {
      const { width, height } = e.nativeEvent.layout;
      size.current = { width, height };
      pressScale.value = glassPressScale(width, height);
    },
    [pressScale],
  );
  const onTouchStart = useCallback(
    (e: GestureResponderEvent): void => {
      // A second finger down keeps the first one's hold.
      if (!isActive || hold.current !== null) return;
      const { identifier, pageX, pageY } = e.nativeEvent;
      const touch: Hold = {
        id: String(identifier),
        x: pageX,
        y: pageY,
        landed: null,
      };
      hold.current = touch;
      held.value = withSpring(1, glassPressSpring);
      ref.current?.measure((_x, _y, _w, _h, left, top) => {
        if (hold.current === touch)
          hold.current = {
            ...touch,
            landed: { x: pageX - left, y: pageY - top },
          };
      });
    },
    [held, isActive],
  );
  const onTouchMove = useCallback(
    (e: GestureResponderEvent): void => {
      const from = hold.current;
      if (from === null || !isActive) return;
      // Only the holding finger pulls; others are a pinch or a scroll.
      const finger = e.nativeEvent.touches.find(
        (t) => String(t.identifier) === from.id,
      );
      if (finger === undefined) return;
      const { width, height } = size.current;
      const press = from.landed ?? { x: width / 2, y: height / 2 };
      const target = glassPull(
        press,
        { x: finger.pageX - from.x, y: finger.pageY - from.y },
        size.current,
      );
      moveTo(target, glassFollowSpring(glassFollowMs(width, height)));
    },
    [isActive, moveTo],
  );
  // Lets go of the glass, whichever way the hold ended.
  const release = useCallback((): void => {
    if (hold.current === null) return;
    hold.current = null;
    held.value = withSpring(0, glassPressSpring);
    moveTo(GLASS_AT_REST, glassReleaseSpring);
  }, [held, moveTo]);
  const onTouchEnd = useCallback(
    (e: GestureResponderEvent): void => {
      const from = hold.current;
      // Another finger lifting leaves the hold as it is.
      if (
        from === null ||
        !e.nativeEvent.changedTouches.some(
          (t) => String(t.identifier) === from.id,
        )
      )
        return;
      release();
    },
    [release],
  );
  // A cancel may name only one of the fingers (Android), so it lets go whichever it names.
  const onTouchCancel = useCallback((): void => release(), [release]);
  // A glass that stops answering mid-hold (disabled, Reduce Motion, no longer pressable) lets go now: its own end
  // may never arrive.
  useEffect(() => {
    if (!isActive) release();
  }, [isActive, release]);
  return {
    ref,
    onLayout,
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onTouchCancel,
    held,
    pullX,
    pullY,
    stretchX,
    stretchY,
    pressScale,
  };
}
