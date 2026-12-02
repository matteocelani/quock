// Sheet list row primitive — leading + label + chips/subtitle + trailing, with optional hairline.

import React, { type ReactNode, useEffect } from "react";
import {
  Pressable as RNPressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import clsx from "clsx";
import { type LucideIcon } from "lucide-react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { baseAnimationDurationMs, springEasing } from "@/lib/design/motion";
import { componentLayout, iconSize, strokeWidth, timingsNamed } from "@/lib/design/tokens";

export type ListRowChipTone = "neutral" | "accent";
export interface ListRowChip {
  label: string;
  tone?: ListRowChipTone;
  icon?: LucideIcon;
}

export interface ListRowProps {
  // Lucide icon component (or any compatible component with the same prop API). Use the `leading` slot for non-Lucide brand glyphs.
  icon?: LucideIcon;
  /** Custom node in the leading slot. Takes precedence over `icon` when both are passed. */
  leading?: ReactNode;
  label: string;
  subtitle?: string;
  /** Compact pill chips rendered below the label. Strings render with the neutral tone; pass descriptors to opt into the accent tone or attach a leading icon. */
  chips?: readonly (string | ListRowChip)[];
  trailing?: ReactNode;
  /** Small footnote caption rendered top-right of the row (e.g. relative timestamp). */
  trailingMeta?: string;
  onPress?: () => void;
  destructive?: boolean;
  showDivider?: boolean;
  /** Render subtitle at the tiny caption-1 scale instead of the default footnote. Used where the subtitle is supporting metadata (e.g. a byte-size string), not real content. */
  subtitleTiny?: boolean;
  /** Center the leading slot vertically against the full content block. Useful when the row stacks title + chips + subtitle and a radio/checkbox would otherwise sit aligned to the title only. */
  centerLeading?: boolean;
  /** Minimum content height override. Defaults to the iOS 27 regular row height (`listSection.rowHeightRegular`); pass a larger value to pin multi-line rows to a fixed height. */
  minRowHeight?: number;
  /** When true, the visual order becomes label → subtitle → chips (mirrors the ollama.com model card stack). Default is label → chips → subtitle, which is the long-standing settings-row order. */
  chipsBelowSubtitle?: boolean;
  /** Max lines for the subtitle. Defaults to 1; pass 2-3 for the Ollama-style model card where descriptions can run long. */
  subtitleNumberOfLines?: number;
  /** Fade the trailing meta caption to 0. Used by ChatRow during a swipe so the timestamp doesn't visually clash with the revealed action buttons. */
  hideTrailingMeta?: boolean;
  /** Small read-only marker at the trailing end of the subtitle line, under `trailingMeta`, fading with it (ChatRow's pin). */
  metaAccessory?: ReactNode;
  testID?: string;
}

function ListRowImpl({
  icon: IconComponent,
  leading,
  label,
  subtitle,
  chips,
  trailing,
  trailingMeta,
  onPress,
  destructive = false,
  showDivider = true,
  subtitleTiny = false,
  centerLeading = false,
  minRowHeight,
  chipsBelowSubtitle = false,
  subtitleNumberOfLines = 1,
  hideTrailingMeta = false,
  metaAccessory,
  testID,
}: ListRowProps): React.ReactElement {
  const colors = useThemeColors();
  // At accessibility text sizes titles and subtitles wrap instead of truncating.
  const isLargeText = useIsLargeText();
  const labelColor = destructive ? "text-destructive" : "text-label";
  const iconColor = destructive ? colors.destructive : colors.foreground;
  // `leading` wins over `icon` so model-row radios sit in the same slot settings-row icons do.
  const leadingNode =
    leading ??
    (IconComponent ? (
      // The design's icon tile: a soft rounded square behind the glyph, so a row's icon reads as one mark.
      <View
        className="items-center justify-center bg-fill-tertiary"
        style={{ width: componentLayout.listSection.iconTile, height: componentLayout.listSection.iconTile, borderRadius: componentLayout.listSection.iconTileRadius }}
      >
        <IconComponent size={iconSize.lg} color={iconColor} />
      </View>
    ) : null);
  // ChatRow toggles this during swipe so the timestamp doesn't overlap the revealed action buttons.
  const trailingMetaOpacity = useSharedValue(hideTrailingMeta ? 0 : 1);
  useEffect(() => {
    trailingMetaOpacity.value = withTiming(hideTrailingMeta ? 0 : 1, {
      duration: timingsNamed.trailingFade,
    });
  }, [hideTrailingMeta, trailingMetaOpacity]);
  const trailingMetaAnimStyle = useAnimatedStyle(() => ({
    opacity: trailingMetaOpacity.value,
  }));
  // `centerLeading` centers a radio/checkbox against the full label+chips+subtitle stack rather than just the label.
  // A one-line row centers its icon and chevron; a stacked one top-aligns them unless the caller asks to center.
  const isSingleLine = !subtitle && !(chips && chips.length > 0) && !metaAccessory;
  const alignmentClass = centerLeading || isSingleLine ? "items-center" : "items-start";
  // Render the divider as a `borderBottom` on the content itself — a sibling `<View>` with `height: hairlineWidth` rasterises irregularly above the Glass blur, while iOS's native border-hairline path stays stable.
  const contentStyle = React.useMemo(() => {
    // 16pt inset + 52pt regular-row floor from the token — minHeight lets stacked rows (chips/subtitle) grow past it naturally. §15 leading/content/trailing gap is the same 16pt as the inset (gap-* tiers miss it at the 14px rem).
    const base: ViewStyle = {
      paddingHorizontal: componentLayout.listSection.insetX,
      columnGap: componentLayout.listSection.insetX,
      minHeight: minRowHeight ?? componentLayout.listSection.rowHeightRegular,
    };
    if (showDivider) {
      base.borderBottomWidth = StyleSheet.hairlineWidth;
      base.borderBottomColor = colors.border;
    }
    return base;
  }, [minRowHeight, showDivider, colors.border]);
  const content = (
    <View
      className={clsx("flex-row py-3.5", alignmentClass)}
      style={contentStyle}
    >
      {leadingNode ? <View className="self-center">{leadingNode}</View> : null}
      <View className="flex-1">
        <View className="flex-row items-center gap-2">
          <Text
            // §15 row title = labels/primary (#000 light), one tier above `foreground`.
            className={clsx("flex-1 font-sans text-body", labelColor)}
            numberOfLines={isLargeText ? undefined : 1}
          >
            {label}
          </Text>
          {trailingMeta ? (
            <Animated.View style={trailingMetaAnimStyle}>
              <Text
                // Tertiary, not secondary: a timestamp is metadata, and at the same tint as the subtitle beside it the
                // row reads as two equal columns instead of a title with a note.
                className="font-sans text-footnote text-label-tertiary"
                numberOfLines={1}
              >
                {trailingMeta}
              </Text>
            </Animated.View>
          ) : null}
        </View>
        {/* Order toggled by `chipsBelowSubtitle` so the model picker can mirror the ollama.com card stack while other consumers keep chips-first. */}
        {chipsBelowSubtitle && subtitle ? (
          <Text
            className={clsx(
              "font-sans text-muted-foreground mt-1",
              subtitleTiny ? "text-caption-1" : "text-footnote",
            )}
            numberOfLines={isLargeText ? undefined : subtitleNumberOfLines}
          >
            {subtitle}
          </Text>
        ) : null}
        {chips && chips.length > 0 ? (
          <View className="flex-row flex-wrap gap-1 mt-1">
            {chips.map((chip) => {
              const descriptor: ListRowChip =
                typeof chip === "string" ? { label: chip } : chip;
              const Icon = descriptor.icon;
              const isAccent = descriptor.tone === "accent";
              return (
                <View
                  key={descriptor.label}
                  className={clsx(
                    "flex-row items-center gap-1 rounded-full px-2 py-0.5 border",
                    isAccent
                      ? "bg-primary border-primary"
                      : "bg-muted border-border",
                  )}
                >
                  {Icon ? (
                    <Icon
                      size={iconSize.xs}
                      color={isAccent ? colors.primaryForeground : colors.mutedForeground}
                      strokeWidth={strokeWidth.bold}
                    />
                  ) : null}
                  <Text
                    className={clsx(
                      "font-mono text-caption-2",
                      isAccent ? "text-primary-foreground" : "text-muted-foreground",
                    )}
                  >
                    {descriptor.label}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}
        {!chipsBelowSubtitle && metaAccessory ? (
          // The line stays even with no subtitle, so a marked row keeps the height of its neighbours.
          <View className="flex-row items-center mt-1">
            <Text
              className={clsx(
                "flex-1 font-sans text-muted-foreground",
                subtitleTiny ? "text-caption-1" : "text-footnote",
              )}
              numberOfLines={isLargeText ? undefined : subtitleNumberOfLines}
            >
              {subtitle ?? ""}
            </Text>
            <Animated.View style={trailingMetaAnimStyle}>
              {metaAccessory}
            </Animated.View>
          </View>
        ) : null}
        {!chipsBelowSubtitle && !metaAccessory && subtitle ? (
          <Text
            className={clsx(
              "font-sans text-muted-foreground mt-1",
              subtitleTiny ? "text-caption-1" : "text-footnote",
            )}
            numberOfLines={isLargeText ? undefined : subtitleNumberOfLines}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing ? <View className="self-center">{trailing}</View> : null}
    </View>
  );
  return onPress ? (
    <ListRowPressable
      onPress={onPress}
      testID={testID}
      highlightColor={colors.muted}
    >
      {content}
    </ListRowPressable>
  ) : (
    <View testID={testID}>{content}</View>
  );
}

interface ListRowPressableProps {
  onPress: () => void;
  testID?: string;
  highlightColor: string;
  children: ReactNode;
}
// Settings-table press cue: background fades in to surface-2 on press and out on release.
function ListRowPressable({
  onPress,
  testID,
  highlightColor,
  children,
}: ListRowPressableProps): React.ReactElement {
  const pressed = useSharedValue(0);
  const handlePressIn = (): void => {
    pressed.value = withTiming(1, {
      duration: timingsNamed.press,
      easing: springEasing,
    });
  };
  const handlePressOut = (): void => {
    pressed.value = withTiming(0, {
      duration: baseAnimationDurationMs,
      easing: springEasing,
    });
  };
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: pressed.value,
  }));
  return (
    <RNPressable
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      testID={testID}
      accessibilityRole="button"
    >
      <View>
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: highlightColor }, animatedStyle]}
        />
        {children}
      </View>
    </RNPressable>
  );
}

export const ListRow = React.memo(ListRowImpl);
