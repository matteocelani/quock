// The design's segmented control (.q-seg): a fill-tertiary pill track, a sliding selected pill, an optional count per option.

import clsx from "clsx";
import React, { useEffect, useState } from "react";
import { LayoutChangeEvent, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { Pressable } from "@/components/ui/Pressable";
import { useHaptics } from "@/lib/hooks/useHaptics";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { toggleSpring } from "@/lib/design/motion";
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
  useEffect(() => {
    progress.value = withSpring(selectedIndex, toggleSpring);
  }, [selectedIndex, progress]);
  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * segmentWidth }],
    width: segmentWidth,
  }));
  const handleLayout = (e: LayoutChangeEvent): void => {
    setWidth(e.nativeEvent.layout.width);
  };
  // Percentage fallback paints an approximate first frame until onLayout delivers exact widths: Fabric drops `flex: 1` on Pressable here.
  const segmentPercent: `${number}%` =
    options.length > 0 ? `${100 / options.length}%` : "100%";
  return (
    <View
      onLayout={handleLayout}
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
          className="absolute bg-segmented-selected rounded-full"
          style={[{ top: inset, bottom: inset, left: inset, boxShadow: boxShadow.control }, indicatorStyle]}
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
