// The design's segmented control (.q-seg): a fill-tertiary pill track, a sliding selected pill, an optional count per option.
// Travelling, the selected pill swells into a clear lens; held, it can be dragged to another option.

import clsx from "clsx";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { LayoutChangeEvent, Text, View } from "react-native";
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { Pressable } from "@/components/ui/Pressable";
import { useLensDrag, type LensDragEnd } from "@/components/ui/useLensDrag";
import { useLensLook } from "@/components/ui/useLensLook";
import { useHaptics } from "@/lib/hooks/useHaptics";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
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

export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  isDisabled = false,
  className,
  testID,
  accessibilityLabel,
}: SegmentedControlProps<T>): React.ReactElement {
  const isLargeText = useIsLargeText();
  const haptics = useHaptics();
  const height = isLargeText ? SC.ax.height : SC.height;
  const inset = isLargeText ? SC.ax.inset : SC.inset;
  // Indicator positions in absolute px; hidden until the first layout measurement arrives.
  const [width, setWidth] = useState<number>(0);
  const segmentWidth = options.length > 0 ? Math.max(0, width - inset * 2) / options.length : 0;
  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const progress = useSharedValue(selectedIndex);
  const target = useSharedValue(selectedIndex);
  const held = useSharedValue(0);
  const lens = useSharedValue(0);
  const trackRef = useRef<View>(null);
  // The option the finger landed on, once measured: only a press on the selection drags it.
  const landedOn = useRef<number | null>(null);
  const isDragging = useRef(false);
  const lastIndex = options.length - 1;
  useEffect(() => {
    target.value = selectedIndex;
    if (!isDragging.current)
      progress.value = withSpring(selectedIndex, lensTravelSpring);
  }, [selectedIndex, progress, target]);
  // The selection is a lens while held on it, and while it travels to another option.
  useAnimatedReaction(
    () =>
      held.value > 0 ||
      Math.abs(progress.value - target.value) > LENS.travelThreshold,
    (isLens, wasLens) => {
      if (isLens !== wasLens)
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
        landedOn.current = null;
        trackRef.current?.measure((_x, _y, _w, _h, left) => {
          const index = Math.floor(
            (pageX - left - inset) / Math.max(segmentWidth, 1),
          );
          landedOn.current = index;
          if (index === selectedIndex) held.value = 1;
        });
      },
      [held, inset, segmentWidth, selectedIndex],
    ),
    onDrag: useCallback(
      (dx: number): void => {
        if (landedOn.current !== selectedIndex) return;
        isDragging.current = true;
        progress.value = withSpring(draggedTo(dx), lensDragSpring);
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
        } else {
          progress.value = withSpring(selectedIndex, lensTravelSpring);
        }
      },
      [draggedTo, haptics, onChange, options, progress, selectedIndex],
    ),
    onLetGo: useCallback((): void => {
      held.value = 0;
      // Taken by a scroll mid-drag: the selection goes back where it was.
      if (isDragging.current) {
        isDragging.current = false;
        progress.value = withSpring(target.value, lensTravelSpring);
      }
    }, [held, progress, target]),
  });
  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: progress.value * segmentWidth },
      { scaleX: 1 + lens.value * SC.lensGrow.width },
      { scaleY: 1 + lens.value * SC.lensGrow.height },
    ],
    width: segmentWidth,
  }));
  const lensLook = useLensLook(lens, useThemeColors().segmentedSelected);
  const handleLayout = (e: LayoutChangeEvent): void => {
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
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={textScaleCap.control}
                className={clsx("shrink font-sans font-medium text-subhead", isSelected ? "text-foreground" : "text-label-secondary")}
              >
                {opt.label}
              </Text>
              {hasCount ? (
                <Text numberOfLines={1} maxFontSizeMultiplier={textScaleCap.control} className="font-sans font-medium text-subhead text-label-secondary">
                  {opt.count}
                </Text>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
