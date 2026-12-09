// A row of a grouped card: icon tile, title with an optional line under it, a plain value and a trailing accessory.
// Screens reach it through the Row presets (patterns/Row.tsx); the geometry props below are theirs.

import React, { useContext, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import clsx from "clsx";
import { type LucideIcon } from "lucide-react-native";
import ArrowUpRight from "lucide-react-native/icons/arrow-up-right";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import ChevronsUpDown from "lucide-react-native/icons/chevrons-up-down";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { RowSeparatorContext } from "@/components/patterns/Section";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { Text, type TextVariant, type TextWeight } from "@/components/ui/Text";
import type { Tone } from "@/components/ui/vocabulary";
import { useTextScale } from "@/lib/device/textScale";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { baseAnimationDurationMs, springEasing } from "@/lib/design/motion";
import { withAlpha } from "@/lib/design/color";
import { componentLayout, opacity, timingsNamed } from "@/lib/design/tokens";

// `muted` is an unavailable row that stays to give its reason: the title steps down to secondary.
export type ListRowTone = Tone;
export type ListRowAccessory = "chevron" | "updown" | "external" | "none";

const ROW_ICON_SIZE = 17;
const ROW_ICON_SIZE_LARGE = 23;
const ACCESSORY_SIZE = 18;

export interface ListRowProps {
  // Lucide icon in the soft tile. Use `leading` for a brand glyph or a custom tile.
  icon?: LucideIcon;
  // A system hue for the tile (.q-hue): the glyph in the hue over a 15% wash of it, instead of label on fill.
  iconTint?: string;
  // A glyph that is not a Lucide icon (a brand mark, the bear) in the same tile; `scale` grows it with the tile at AX sizes.
  renderGlyph?: (color: string, scale: number) => ReactNode;
  leading?: ReactNode;
  label: string;
  subtitle?: string;
  // A node in the subtitle's place (a link, a spinner beside its line); the caller then gives the spoken label.
  subtitleNode?: ReactNode;
  // Plain secondary text before the accessory. At accessibility text sizes it moves under the title.
  value?: string;
  // Draws the value as a capsule badge on the secondary fill (Plan), instead of plain text.
  isValueBadge?: boolean;
  trailing?: ReactNode;
  accessory?: ListRowAccessory;
  tone?: ListRowTone;
  onPress?: () => void;
  onLongPress?: () => void;
  // A pickable row that is the current choice, as VoiceOver reads it.
  isSelected?: boolean;
  // Lines the title may take before truncating; accessibility text sizes lift the limit.
  titleLines?: number;
  // Secondary text on the title line's right edge ("Custom"), for a row whose subtitle runs long.
  meta?: string;
  // Lines the subtitle may take (default 2), and the air between the title and it (default 0).
  subtitleLines?: number;
  bodyGap?: number;
  minHeight?: number;
  padY?: number;
  // The leading inset, for a row whose frame draws it at 14 (a sheet's rows); defaults to 16.
  padLeft?: number;
  // The title's style: body (default), headline (semibold body, a link row that leads a page) or subhead (semibold,
  // the denser facts of How it works).
  titleVariant?: ListRowTitleVariant;
  testID?: string;
  accessibilityLabel?: string;
}

export type ListRowTitleVariant = "body" | "headline" | "subhead";
const TITLE_TYPE: Record<ListRowTitleVariant, { variant: TextVariant; weight?: TextWeight }> = {
  body: { variant: "body" },
  headline: { variant: "headline" },
  subhead: { variant: "subhead", weight: "semibold" },
};

// design: 00-components.html#Components · Settings rows
function ListRowImpl({
  icon,
  iconTint,
  renderGlyph,
  leading,
  label,
  subtitle,
  subtitleNode,
  value,
  isValueBadge = false,
  trailing,
  accessory = "none",
  tone = "default",
  onPress,
  onLongPress,
  isSelected,
  titleLines = 1,
  meta,
  subtitleLines = 2,
  bodyGap = 0,
  minHeight,
  padY,
  padLeft,
  titleVariant = "body",
  testID,
  accessibilityLabel,
  ref,
}: ListRowProps & { ref?: React.Ref<View> }): React.ReactElement {
  const colors = useThemeColors();
  const { isLarge: isLargeText } = useTextScale();
  const layout = componentLayout.listSection;
  // Half the separator on each side keeps a 52pt row centred and makes a taller one grow by the stroke.
  const strokePad = useContext(RowSeparatorContext) ? layout.stroke / 2 : 0;
  const tile = isLargeText ? layout.iconTileLarge : layout.iconTile;
  const tileRadius = isLargeText ? layout.iconTileLargeRadius : layout.iconTileRadius;
  const glyphScale = isLargeText ? ROW_ICON_SIZE_LARGE / ROW_ICON_SIZE : 1;
  const leadingNode =
    leading ??
    (renderGlyph ? (
      <View
        className="items-center justify-center bg-fill-tertiary"
        style={{ width: tile, height: tile, borderRadius: tileRadius }}
      >
        {renderGlyph(colors.foreground, glyphScale)}
      </View>
    ) : icon ? (
      <View
        className={clsx("items-center justify-center", iconTint === undefined && "bg-fill-tertiary")}
        style={{
          width: tile,
          height: tile,
          borderRadius: tileRadius,
          ...(iconTint !== undefined ? { backgroundColor: withAlpha(iconTint, opacity.hueWash) } : null),
        }}
      >
        {/* The settings frames draw row glyphs at 1.9; a tinted glyph takes 2, as AI Data draws it. */}
        <Icon
          icon={icon}
          size={isLargeText ? ROW_ICON_SIZE_LARGE : ROW_ICON_SIZE}
          color={iconTint}
          stroke={iconTint !== undefined ? "bold" : "row"}
        />
      </View>
    ) : null);
  const AccessoryIcon =
    accessory === "chevron" ? ChevronRight : accessory === "updown" ? ChevronsUpDown : accessory === "external" ? ArrowUpRight : null;
  const accessoryNode = AccessoryIcon ? (
    <Icon icon={AccessoryIcon} size={ACCESSORY_SIZE} color={colors.labelTertiary} stroke="heavy" />
  ) : null;
  const badge =
    value !== undefined && isValueBadge ? (
      <View
        className="items-center justify-center rounded-full bg-fill-secondary"
        style={{ minHeight: layout.badgeHeight, paddingHorizontal: layout.badgePadX }}
      >
        <Text variant="footnote" weight="semibold" tone="muted">
          {value}
        </Text>
      </View>
    ) : null;
  const belowTitle = isLargeText ? value : undefined;
  const title = TITLE_TYPE[titleVariant];
  const content = (
    <HStack
      style={{
        minHeight: minHeight ?? layout.rowHeightRegular,
        paddingVertical: (isLargeText ? layout.rowGapLarge : (padY ?? layout.rowPadY)) + strokePad,
        paddingLeft: padLeft ?? layout.insetX,
        paddingRight: layout.rowPadRight,
        gap: isLargeText ? layout.rowGapLarge : layout.rowGap,
      }}
    >
      {leadingNode}
      <View className="flex-1" style={{ minWidth: 0, gap: isLargeText ? Math.max(bodyGap, layout.bodyGapLarge) : bodyGap }}>
        <HStack justify="between" style={{ gap: layout.rowGap }}>
          <Text
            variant={title.variant}
            weight={title.weight}
            tone={tone}
            className="shrink"
            numberOfLines={isLargeText ? undefined : titleLines}
          >
            {label}
          </Text>
          {meta ? (
            <Text variant="subhead" tone="muted">
              {meta}
            </Text>
          ) : null}
        </HStack>
        {subtitleNode ??
          (subtitle ? (
            <Text variant="footnote" tone="muted" numberOfLines={isLargeText ? undefined : subtitleLines}>
              {subtitle}
            </Text>
          ) : null)}
        {belowTitle !== undefined ? (
          badge !== null ? (
            <View className="items-start">{badge}</View>
          ) : (
            <Text variant="subhead" tone="muted">
              {belowTitle}
            </Text>
          )
        ) : null}
      </View>
      {!isLargeText && badge !== null ? badge : null}
      {!isLargeText && value !== undefined && badge === null ? (
        <Text tone="muted" className="shrink" numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {trailing}
      {accessoryNode}
    </HStack>
  );
  // VoiceOver reads the row as one element: its title and subtitle, then the value ("Theme, System").
  const spokenLabel = accessibilityLabel ?? (subtitle ? `${label}, ${subtitle}` : label);
  const spokenValue = value !== undefined ? { text: value } : undefined;
  if (!onPress && !onLongPress) {
    // A row with its own control (a switch, a link under the title) stays open so the control keeps its own focus.
    if (trailing !== undefined || subtitleNode !== undefined)
      return (
        <View ref={ref} testID={testID}>
          {content}
        </View>
      );
    return (
      <View
        ref={ref}
        testID={testID}
        accessible
        accessibilityLabel={spokenLabel}
        accessibilityValue={spokenValue}
      >
        {content}
      </View>
    );
  }
  return (
    <HighlightPressable
      ref={ref}
      onPress={onPress}
      onLongPress={onLongPress}
      testID={testID}
      accessibilityLabel={spokenLabel}
      accessibilityValue={spokenValue}
      accessibilityRole={accessory === "external" ? "link" : "button"}
      accessibilityState={isSelected === undefined ? undefined : { selected: isSelected }}
      highlightColor={colors.fillTertiary}
    >
      {content}
    </HighlightPressable>
  );
}

interface HighlightPressableProps {
  onPress?: () => void;
  onLongPress?: () => void;
  testID?: string;
  accessibilityLabel: string;
  accessibilityValue?: { text: string };
  accessibilityRole: "button" | "link";
  accessibilityState?: { selected: boolean };
  highlightColor: string;
  children: ReactNode;
  ref?: React.Ref<View>;
}
// Press cue of a settings table: the highlight fades in on touch and out on release, and the row never scales.
function HighlightPressable({ highlightColor, children, ...press }: HighlightPressableProps): React.ReactElement {
  const pressed = useSharedValue(0);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: pressed.value }));
  return (
    <Pressable
      {...press}
      scale={1}
      onPressIn={(): void => {
        pressed.value = withTiming(1, { duration: timingsNamed.press, easing: springEasing });
      }}
      onPressOut={(): void => {
        pressed.value = withTiming(0, { duration: baseAnimationDurationMs, easing: springEasing });
      }}
    >
      <View>
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: highlightColor }, animatedStyle]}
        />
        {children}
      </View>
    </Pressable>
  );
}

export const ListRow = React.memo(ListRowImpl);
