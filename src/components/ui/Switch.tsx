// Boolean toggle with the iOS geometry (51×31 track, round white knob) — values flow through `componentLayout.toggleSwitch`, `motion`, `shadow`.
// Held or travelling, the knob swells into a clear lens; it can be dragged, and a flick sends it the way it was flicked.

import React, { useCallback, useEffect, useRef } from "react";
import { View } from "react-native";
import Animated, {
  interpolateColor,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { Pressable } from "@/components/ui/Pressable";
import { useLensDrag, type LensDragEnd } from "@/components/ui/useLensDrag";
import { useLensLook } from "@/components/ui/useLensLook";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import {
  glassPressSpring,
  lensDragSpring,
  lensTravelSpring,
} from "@/lib/design/motion";
import { componentLayout, motion, shadow, size } from "@/lib/design/tokens";
import { isReleasedOn } from "@/lib/geometry/flick";

export interface SwitchProps {
  isOn: boolean;
  onValueChange: (v: boolean) => void;
  isDisabled?: boolean;
  testID?: string;
  accessibilityLabel?: string;
}
const S = componentLayout.toggleSwitch;
const LENS = componentLayout.controlLens;
// Vertical slop lifts the 31pt track to the 44pt HIG hit target (width already exceeds it).
const HIT_SLOP_Y = (size.hitTargetMin - S.trackHeight) / 2;
const TRAVEL = S.trackWidth - S.knobWidth - S.inset * 2;

export function Switch({
  isOn,
  onValueChange,
  isDisabled = false,
  testID,
  accessibilityLabel,
}: SwitchProps): React.ReactElement {
  const colors = useThemeColors();
  // Where the knob is (0 off, 1 on) and where it is going; the track's colour follows the knob.
  const position = useSharedValue(isOn ? 1 : 0);
  const target = useSharedValue(isOn ? 1 : 0);
  const isHeld = useSharedValue(false);
  const lens = useSharedValue(0);
  // Where the knob stood when the finger landed, so a drag moves it from there.
  const dragFrom = useRef(isOn ? 1 : 0);
  const isDragging = useRef(false);
  // OFF = solid system fill inside the surface, ON = the semantic toggle green.
  const offColor = colors.fillSecondary;
  const onColor = colors.toggleOn;
  useEffect(() => {
    target.value = isOn ? 1 : 0;
    if (!isDragging.current)
      position.value = withSpring(isOn ? 1 : 0, lensTravelSpring);
  }, [isOn, position, target]);
  // The knob is a lens while held, and while it travels to its side.
  useAnimatedReaction(
    () =>
      isHeld.value ||
      Math.abs(position.value - target.value) > LENS.travelThreshold,
    (isLens, wasLens) => {
      if (isLens !== wasLens)
        lens.value = withSpring(isLens ? 1 : 0, glassPressSpring);
    },
  );
  const drag = useLensDrag({
    isEnabled: !isDisabled,
    onHold: useCallback((): void => {
      dragFrom.current = target.value;
      isHeld.value = true;
    }, [isHeld, target]),
    onDrag: useCallback(
      (dx: number): boolean => {
        isDragging.current = true;
        position.value = withSpring(
          Math.min(1, Math.max(0, dragFrom.current + dx / TRAVEL)),
          lensDragSpring,
        );
        return true;
      },
      [position],
    ),
    onDrop: useCallback(
      ({ dx, speed }: LensDragEnd): void => {
        const isNowOn = isReleasedOn(
          Math.min(1, Math.max(0, dragFrom.current + dx / TRAVEL)),
          speed,
        );
        isDragging.current = false;
        if (isNowOn !== isOn) onValueChange(isNowOn);
        // Then to the side the owner settled on: it may refuse the change (a permission declined), or take it later.
        setTimeout(() => {
          position.value = withSpring(target.value, lensTravelSpring);
        }, 0);
      },
      [isOn, onValueChange, position, target],
    ),
    onLetGo: useCallback((): void => {
      isHeld.value = false;
      // Taken by a scroll mid-drag: the knob goes back to its side.
      if (isDragging.current) {
        isDragging.current = false;
        position.value = withSpring(target.value, lensTravelSpring);
      }
    }, [isHeld, position, target]),
  });
  // Clamp the spring overshoot so the thumb never visually exits the track.
  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      Math.min(1, Math.max(0, position.value)),
      [0, 1],
      [offColor, onColor],
    ),
  }));
  const thumbStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX:
          Math.min(
            1 + motion.thumbOvershoot,
            Math.max(-motion.thumbOvershoot, position.value),
          ) * TRAVEL,
      },
      { scale: 1 + lens.value * (S.lensScale - 1) },
    ],
    // A clear lens casts almost nothing (shadowOpacity on iOS, elevation on Android).
    shadowOpacity: shadow.thumb.opacity * (1 - lens.value),
    elevation: shadow.thumb.elevation * (1 - lens.value),
  }));
  const lensLook = useLensLook(lens, colors.thumbFill);
  const handlePress = (): void => {
    // A press that became a drag has already decided.
    if (isDisabled || drag.wasDragged()) return;
    onValueChange(!isOn);
  };
  return (
    <View
      onTouchStart={drag.onTouchStart}
      onTouchMove={drag.onTouchMove}
      onTouchEnd={drag.onTouchEnd}
      onTouchCancel={drag.onTouchCancel}
    >
      {/* Disable press-scale so only the knob animates; Pressable supplies haptics, hit area, and the disabled opacity tier. */}
      <Pressable
        onPress={handlePress}
        isDisabled={isDisabled}
        scale={1}
        hitSlop={{ top: HIT_SLOP_Y, bottom: HIT_SLOP_Y }}
        testID={testID}
        accessibilityLabel={accessibilityLabel}
        accessibilityRole="switch"
        accessibilityState={{ checked: isOn, disabled: isDisabled }}
      >
        <Animated.View
          style={[
            {
              width: S.trackWidth,
              height: S.trackHeight,
              borderRadius: S.trackHeight / 2,
              padding: S.inset,
              justifyContent: "center",
            },
            trackStyle,
          ]}
        >
          <Animated.View
            style={[
              {
                width: S.knobWidth,
                height: S.knobHeight,
                borderRadius: S.knobHeight / 2,
                shadowColor: colors.shadow,
                shadowRadius: shadow.thumb.radius,
                shadowOffset: { width: 0, height: shadow.thumb.offsetY },
              },
              lensLook,
              thumbStyle,
            ]}
          />
        </Animated.View>
      </Pressable>
    </View>
  );
}
