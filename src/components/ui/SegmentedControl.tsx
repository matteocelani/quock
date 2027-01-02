// The design's segmented control (.q-seg): a fill-tertiary pill track, a sliding selected pill, an optional count per option.
// Travelling, the selected pill swells into a clear lens; held, it can be dragged to another option.

import clsx from "clsx";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { LayoutChangeEvent, View } from "react-native";
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { Pressable } from "@/components/ui/Pressable";
import { ScaledText } from "@/components/ui/ScaledText";
import { useLensDrag, type LensDragEnd } from "@/components/ui/useLensDrag";
import { useLensLook } from "@/components/ui/useLensLook";
import { useHaptics } from "@/lib/hooks/useHaptics";
import { useTextScale } from "@/lib/device/textScale";
import {
  glassPressSpring,
  lensDragSpring,
  lensTravelSpring,
} from "@/lib/design/motion";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { boxShadow, componentLayout, opacity } from "@/lib/design/tokens";
import { textScaleCap } from "@/lib/design/tokens/foundation";

export interface SegmentedOption<T extends string = string> {
  label: string;
  value: T;
  // Shown in secondary beside the label ("Cloud 24"); null while it is not known yet.
  count?: number | null;
  testID?: string;
}

export interface SegmentedControlProps<T extends string = string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (v: T) => void;
  isDisabled?: boolean;
  className?: string;
  testID?: string;
  accessibilityLabel?: string;
}

const SC = componentLayout.segmentedControl;
const LENS = componentLayout.controlLens;

// The option a press landed on, once measured.
interface SegmentPress {
  landedOn: number | null;
}

export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  isDisabled = false,
  className,
  testID,
  accessibilityLabel,
}: SegmentedControlProps<T>): React.ReactElement {
  const isLargeText = useTextScale().isLarge;
  const haptics = useHaptics();
  const height = isLargeText ? SC.ax.height : SC.height;
  const inset = isLargeText ? SC.ax.inset : SC.inset;
  // Indicator positions in absolute px; hidden until first layout measurement arrives.
  const [width, setWidth] = useState<number>(0);
  const segmentWidthOf = (trackWidth: number): number =>
    options.length > 0 ? Math.max(0, trackWidth - inset * 2) / options.length : 0;
  const segmentWidth = segmentWidthOf(width);
  // The indicator's worklet reads the width from a shared value, not from the render closure.
  const segmentWidthSV = useSharedValue(segmentWidth);
  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const progress = useSharedValue(selectedIndex);
  const target = useSharedValue(selectedIndex);
  const isHeld = useSharedValue(false);
  const lens = useSharedValue(0);
  const trackRef = useRef<View>(null);
  // The option the finger landed on, once measured: only a press on the selection drags it. One object per press, so a
  // measure that lands after its press has ended is dropped.
  const press = useRef<SegmentPress | null>(null);
  const isDragging = useRef(false);
  const lastIndex = options.length - 1;
  useEffect(() => {
    target.value = selectedIndex;
    if (!isDragging.current)
      progress.value = withSpring(selectedIndex, lensTravelSpring);
  }, [selectedIndex, progress, target]);
  useEffect(() => {
    segmentWidthSV.value = segmentWidth;
  }, [segmentWidth, segmentWidthSV]);
  // The selection is a lens while held on it, and while it travels to another option.
  useAnimatedReaction(
    () =>
      isHeld.value ||
      Math.abs(progress.value - target.value) > LENS.travelThreshold,
    (isLens, isPrevLens) => {
      if (isLens !== isPrevLens)
        lens.value = withSpring(isLens ? 1 : 0, glassPressSpring);
    },
  );
  const draggedTo = useCallback(
    (dx: number): number =>
      Math.min(
        lastIndex,
        Math.max(0, selectedIndex + dx / Math.max(segmentWidth, 1)),
      ),
    [lastIndex, segmentWidth, selectedIndex],
  );
  const drag = useLensDrag({
    isEnabled: !isDisabled && segmentWidth > 0,
    onHold: useCallback(
      (pageX: number): void => {
        const current: SegmentPress = { landedOn: null };
        press.current = current;
        trackRef.current?.measure((_x, _y, _w, _h, left) => {
          if (press.current !== current) return;
          const landedOn = Math.floor(
            (pageX - left - inset) / Math.max(segmentWidth, 1),
          );
          press.current = { landedOn };
          if (landedOn === selectedIndex) isHeld.value = true;
        });
      },
      [inset, isHeld, segmentWidth, selectedIndex],
    ),
    onDrag: useCallback(
      (dx: number): boolean => {
        // A press elsewhere, or one not yet measured, stays a tap.
        if (press.current?.landedOn !== selectedIndex) return false;
        isDragging.current = true;
        progress.value = withSpring(draggedTo(dx), lensDragSpring);
        return true;
      },
      [draggedTo, progress, selectedIndex],
    ),
    onDrop: useCallback(
      ({ dx }: LensDragEnd): void => {
        if (!isDragging.current) return;
        isDragging.current = false;
        const index = Math.round(draggedTo(dx));
        const picked = options[index];
        if (index !== selectedIndex && picked !== undefined) {
          haptics.selection();
          onChange(picked.value);
        }
        // Then to the option the owner settled on, which may not be the one picked.
        setTimeout(() => {
          progress.value = withSpring(target.value, lensTravelSpring);
        }, 0);
      },
      [draggedTo, haptics, onChange, options, progress, selectedIndex, target],
    ),
    onLetGo: useCallback((): void => {
      press.current = null;
      isHeld.value = false;
      // Taken by a scroll mid-drag: the selection goes back where it was.
      if (isDragging.current) {
        isDragging.current = false;
        progress.value = withSpring(target.value, lensTravelSpring);
      }
    }, [isHeld, progress, target]),
  });
  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: progress.value * segmentWidthSV.value },
      { scaleX: 1 + lens.value * SC.lensGrow.width },
      { scaleY: 1 + lens.value * SC.lensGrow.height },
    ],
    width: segmentWidthSV.value,
  }));
  const lensLook = useLensLook(lens, useThemeColors().segmentedSelected);
  const handleLayout = (e: LayoutChangeEvent): void => {
    // Set before the re-render mounts the indicator, so its first frame already has the width.
    segmentWidthSV.value = segmentWidthOf(e.nativeEvent.layout.width);
    setWidth(e.nativeEvent.layout.width);
  };
  // Percentage fallback paints an approximate first frame until onLayout delivers exact widths: Fabric drops `flex: 1` on Pressable here.
  const segmentPercent: `${number}%` =
    options.length > 0 ? `${100 / options.length}%` : "100%";
  return (
    <View
      ref={trackRef}
      onLayout={handleLayout}
      onTouchStart={drag.onTouchStart}
      onTouchMove={drag.onTouchMove}
      onTouchEnd={drag.onTouchEnd}
      onTouchCancel={drag.onTouchCancel}
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="tablist"
      className={clsx(
        "bg-fill-tertiary rounded-full flex-row",
        className,
      )}
      style={{ height, padding: inset, ...(isDisabled ? { opacity: opacity.disabled } : null) }}
    >
      {width > 0 ? (
        <Animated.View
          pointerEvents="none"
          className="absolute rounded-full"
          style={[
            {
              top: inset,
              bottom: inset,
              left: inset,
              boxShadow: boxShadow.control,
            },
            lensLook,
            indicatorStyle,
          ]}
        />
      ) : null}
      {options.map((opt) => {
        const isSelected = opt.value === value;
        const hasCount = opt.count !== undefined && opt.count !== null;
        return (
          // No press-scale: a scaling cell inside the track reads wrong. The inner View owns its height, since the
          // Pressable's animated wrapper has no definite height for flex-1 to resolve against.
          <Pressable
            key={opt.value}
            onPress={(): void => {
              // A press that became a drag has already decided.
              if (drag.wasDragged()) return;
              // A new segment plays Selection; the one already chosen stays silent.
              if (!isSelected) haptics.selection();
              onChange(opt.value);
            }}
            isDisabled={isDisabled}
            scale={1}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSelected, disabled: isDisabled }}
            accessibilityLabel={hasCount ? `${opt.label}, ${opt.count}` : opt.label}
            testID={opt.testID}
            style={{ width: width > 0 ? segmentWidth : segmentPercent }}
          >
            <View
              className="flex-row items-center justify-center"
              style={{ height: height - inset * 2, paddingHorizontal: SC.optionPaddingX, gap: SC.countGap }}
            >
              {/* Selection is the pill and the label's ink: the weight stays medium in both states. */}
              <ScaledText
                numberOfLines={1}
                maxFontSizeMultiplier={textScaleCap.control}
                className={clsx("shrink font-sans font-medium text-subhead", isSelected ? "text-foreground" : "text-label-secondary")}
              >
                {opt.label}
              </ScaledText>
              {hasCount ? (
                <ScaledText numberOfLines={1} maxFontSizeMultiplier={textScaleCap.control} className="font-sans font-medium text-subhead text-label-secondary">
                  {opt.count}
                </ScaledText>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
