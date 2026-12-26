// A surface that grows out of the control that opened it and folds back into it on close, instead of fading in place.
// It stays in the layout until the fold ends, so what sits under it does not jump while it closes.

import React, { useCallback, useEffect, useRef, useState } from "react";
import type { LayoutChangeEvent, StyleProp, ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { surfaceSpring } from "@/lib/design/motion";

// The share of the unfold over which the surface fades in; folding, it fades over the same last share.
const FADE_SHARE = 0.5;

// The control a surface unfolds out of: its centre from the surface's bottom-left corner (y grows down) and its size.
export interface UnfoldAnchor {
  x: number;
  y: number;
  diameter: number;
}

// The surface shrunk to the anchor's size and centred on it, about its bottom-left corner (`transformOrigin`).
function foldedAt(
  anchor: UnfoldAnchor,
  width: number,
  height: number,
): { x: number; y: number; scale: number } {
  "worklet";
  const scale = anchor.diameter / Math.max(width, 1);
  return {
    x: anchor.x - (scale * width) / 2,
    y: anchor.y + (scale * height) / 2,
    scale,
  };
}

export interface UnfoldProps {
  isOpen: boolean;
  // Where the opening control sits, from this surface's bottom-left corner.
  anchor: UnfoldAnchor;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

function UnfoldImpl({
  isOpen,
  anchor,
  style,
  children,
}: UnfoldProps): React.ReactElement | null {
  // The last open content stays drawn through the fold, when the caller has already cleared it.
  const shownRef = useRef<React.ReactNode>(children);
  if (isOpen) shownRef.current = children;
  const [isMounted, setIsMounted] = useState<boolean>(isOpen);
  const progress = useSharedValue(0);
  const anchorValue = useSharedValue<UnfoldAnchor>(anchor);
  useEffect(() => {
    anchorValue.value = anchor;
  }, [anchor, anchorValue]);
  // With Reduce Motion the surface only fades, as it did before it learned to unfold.
  const isReduced = useReducedMotion();
  const isReducedShared = useSharedValue<boolean>(isReduced);
  useEffect(() => {
    isReducedShared.value = isReduced;
  }, [isReduced, isReducedShared]);
  const width = useSharedValue(0);
  const height = useSharedValue(0);
  const isOpenRef = useRef<boolean>(isOpen);
  isOpenRef.current = isOpen;
  // Forgetting the size starts the next opening like the first, at scale 0: started small and faded, this panel had no
  // glass on an iPhone with iOS 27.
  const unmount = useCallback((): void => {
    // The fold's completion lands a frame late on the JS thread: a surface reopened meanwhile must stay.
    if (isOpenRef.current) return;
    width.value = 0;
    setIsMounted(false);
  }, [width]);
  useEffect(() => {
    if (isOpen) {
      setIsMounted(true);
      progress.value = withSpring(1, surfaceSpring);
      return;
    }
    // Folds back on the same spring it opened on, so the glass returns into the control as it left it.
    progress.value = withSpring(0, surfaceSpring, (isFinished) => {
      "worklet";
      if (isFinished) runOnJS(unmount)();
    });
    return () => {
      cancelAnimation(progress);
    };
  }, [isOpen, progress, unmount]);
  const handleLayout = useCallback(
    (e: LayoutChangeEvent): void => {
      width.value = e.nativeEvent.layout.width;
      height.value = e.nativeEvent.layout.height;
    },
    [height, width],
  );
  const animatedStyle = useAnimatedStyle(() => {
    const { x, y } = anchorValue.value;
    // Unmeasured, the first frame has no size to fold from: it is drawn at no size rather than at no opacity, which
    // would keep the system glass waiting for a visible frame.
    if (width.value === 0)
      return {
        transform: [{ translateX: x }, { translateY: y }, { scale: 0 }],
      };
    const folded = foldedAt(anchorValue.value, width.value, height.value);
    // The spring may dip under 0 as it settles; the fold never turns inside out.
    const t = Math.max(0, progress.value);
    if (isReducedShared.value) return { opacity: t, transform: [] };
    return {
      opacity: Math.min(1, t / FADE_SHARE),
      transform: [
        { translateX: folded.x * (1 - t) },
        { translateY: folded.y * (1 - t) },
        { scale: folded.scale + (1 - folded.scale) * t },
      ],
    };
  });
  if (!isMounted) return null;
  return (
    <Animated.View
      onLayout={handleLayout}
      // Folding, the surface is on its way out: it takes no touch and VoiceOver no longer lands on it.
      pointerEvents={isOpen ? "auto" : "none"}
      accessibilityElementsHidden={!isOpen}
      importantForAccessibility={isOpen ? "auto" : "no-hide-descendants"}
      style={[style, { transformOrigin: "left bottom" }, animatedStyle]}
    >
      {shownRef.current}
    </Animated.View>
  );
}

export const Unfold = React.memo(UnfoldImpl);
