// Press and pull for the glass recipe (Android, iOS before 26), which the system glass does by itself: the glass swells
// under the finger, follows a drag a little way, stretched like gel, and swings back when let go.

import { useCallback, useRef } from "react";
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
import { glassFollowSpring, glassReleaseSpring } from "@/lib/design/motion";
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
  onTouchEnd: () => void;
  // Where the glass is pulled to, its stretch, and how far a press swells it at this size.
  pullX: SharedValue<number>;
  pullY: SharedValue<number>;
  stretchX: SharedValue<number>;
  stretchY: SharedValue<number>;
  pressScale: SharedValue<number>;
}

export function useGlassPull(isEnabled: boolean): GlassPullHandle {
  const ref = useRef<View>(null);
  const size = useRef({ width: 0, height: 0 });
  // The finger's first page point, and where it landed inside the glass once measured.
  const start = useRef<{ x: number; y: number } | null>(null);
  const landed = useRef<{ x: number; y: number } | null>(null);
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
      if (!isActive) return;
      const { pageX, pageY } = e.nativeEvent;
      start.current = { x: pageX, y: pageY };
      landed.current = null;
      ref.current?.measure((_x, _y, _w, _h, left, top) => {
        landed.current = { x: pageX - left, y: pageY - top };
      });
    },
    [isActive],
  );
  const onTouchMove = useCallback(
    (e: GestureResponderEvent): void => {
      const from = start.current;
      // A second finger is a pinch or a scroll, not a pull.
      if (from === null || e.nativeEvent.touches.length > 1) return;
      const { width, height } = size.current;
      const press = landed.current ?? { x: width / 2, y: height / 2 };
      const target = glassPull(
        press,
        { x: e.nativeEvent.pageX - from.x, y: e.nativeEvent.pageY - from.y },
        size.current,
      );
      moveTo(target, glassFollowSpring(glassFollowMs(width, height)));
    },
    [moveTo],
  );
  const onTouchEnd = useCallback((): void => {
    if (start.current === null) return;
    start.current = null;
    moveTo(GLASS_AT_REST, glassReleaseSpring);
  }, [moveTo]);
  return {
    ref,
    onLayout,
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    pullX,
    pullY,
    stretchX,
    stretchY,
    pressScale,
  };
}
