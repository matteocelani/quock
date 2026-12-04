// A row of a grouped card: icon tile, title with an optional line under it, a plain value and a trailing accessory.

import React, { useContext, type ReactNode } from "react";
import { Pressable as RNPressable, StyleSheet, Text, View } from "react-native";
import clsx from "clsx";
import { type LucideIcon } from "lucide-react-native";
import ArrowUpRight from "lucide-react-native/icons/arrow-up-right";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import ChevronsUpDown from "lucide-react-native/icons/chevrons-up-down";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { RowSeparatorContext } from "@/components/ui/Section";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { baseAnimationDurationMs, springEasing } from "@/lib/design/motion";
import { withAlpha } from "@/lib/design/color";
import { componentLayout, opacity, strokeWidth, timingsNamed } from "@/lib/design/tokens";

// `muted` is an unavailable row that stays to give its reason: the title steps down to secondary.
export type ListRowTone = "default" | "accent" | "danger" | "muted";
export type ListRowAccessory = "chevron" | "updown" | "external" | "none";

const ROW_ICON_SIZE = 17;
const ROW_ICON_SIZE_LARGE = 23;
// The settings frames draw row glyphs at 1.9 (the Components board's 2 is the minority); a tinted glyph takes 2, as AI Data draws it.
const ROW_ICON_STROKE = 1.9;
const ACCESSORY_SIZE = 18;
const ACCESSORY_STROKE = 2.2;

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
  // Plain secondary text before the accessory. At accessibility text sizes it moves under the title.
  value?: string;
  // Draws the value as a capsule badge on the secondary fill (Plan), instead of plain text.
  isValueBadge?: boolean;
  // An informational notice (.q-notice): its own rounded surface, the icon bare in secondary label and the label as a
  // wrapping subhead. Not pressable and not inside a Section.
  isNotice?: boolean;
  trailing?: ReactNode;
  accessory?: ListRowAccessory;
  tone?: ListRowTone;
  onPress?: () => void;
  onLongPress?: () => void;
  // Lines the title may take before truncating; accessibility text sizes lift the limit.
  titleLines?: number;
  // Secondary text on the title line's right edge ("Custom"), for a row whose subtitle runs long.
  meta?: string;
  // Lines the subtitle may take (default 2), and the air between the title and it (default 0).
  subtitleLines?: number;
  bodyGap?: number;
  minHeight?: number;
  padY?: number;
  // The leading inset, for a row whose frame draws it at 14 (the model sheet's link rows); defaults to 16.
  padLeft?: number;
  // The title's style: body (default), headline (semibold body, a link row that leads a page) or subhead (semibold,
  // the denser facts of How it works).
  titleVariant?: ListRowTitleVariant;
  testID?: string;
  accessibilityLabel?: string;
}

export type ListRowTitleVariant = "body" | "headline" | "subhead";
const TITLE_CLASS: Record<ListRowTitleVariant, string> = {
  body: "text-body",
  headline: "text-headline font-semibold",
  subhead: "text-subhead font-semibold",
};

const TONE_CLASS: Record<ListRowTone, string> = {
  default: "text-label",
  accent: "text-primary",
  danger: "text-destructive",
  muted: "text-label-secondary",
};

// design: 00-components.html#Components · Settings rows
function ListRowImpl({
  icon: Icon,
  iconTint,
  renderGlyph,
  leading,
  label,
  subtitle,
  value,
  isValueBadge = false,
  isNotice = false,
  trailing,
  accessory = "none",
  tone = "default",
  onPress,
  onLongPress,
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
}: ListRowProps): React.ReactElement {
  const colors = useThemeColors();
  const isLargeText = useIsLargeText();
  const layout = componentLayout.listSection;
  // Half the separator on each side keeps a 52pt row centred and makes a taller one grow by the stroke.
  const strokePad = useContext(RowSeparatorContext) ? layout.stroke / 2 : 0;
  const tile = isLargeText ? layout.iconTileLarge : layout.iconTile;
  const tileRadius = isLargeText ? layout.iconTileLargeRadius : layout.iconTileRadius;
  if (isNotice) {
    return (
      <View
        className="flex-row items-start bg-card"
        style={{
          gap: componentLayout.replyNoticeBody.glyphGap,
          paddingVertical: componentLayout.replyNoticeBody.padY,
          paddingLeft: componentLayout.replyNoticeBody.padLeft,
          paddingRight: componentLayout.replyNoticeBody.padRight,
          borderRadius: componentLayout.replyNotice.radius,
          borderWidth: layout.stroke,
          borderColor: colors.separator,
        }}
        accessible
        accessibilityLabel={accessibilityLabel ?? label}
        testID={testID}
      >
        {Icon ? (
          <View style={{ paddingTop: layout.noticeGlyphTop }}>
            <Icon size={layout.noticeGlyph} color={colors.labelSecondary} strokeWidth={ROW_ICON_STROKE} />
          </View>
        ) : null}
        <Text className="flex-1 font-sans text-subhead text-label-secondary">{label}</Text>
      </View>
    );
  }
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
    ) : Icon ? (
      <View
        className={clsx("items-center justify-center", iconTint === undefined && "bg-fill-tertiary")}
        style={{
          width: tile,
          height: tile,
          borderRadius: tileRadius,
          ...(iconTint !== undefined ? { backgroundColor: withAlpha(iconTint, opacity.hueWash) } : null),
        }}
      >
        <Icon
          size={isLargeText ? ROW_ICON_SIZE_LARGE : ROW_ICON_SIZE}
          color={iconTint ?? colors.foreground}
          strokeWidth={iconTint !== undefined ? strokeWidth.bold : ROW_ICON_STROKE}
        />
      </View>
    ) : null);
  const AccessoryIcon =
    accessory === "chevron" ? ChevronRight : accessory === "updown" ? ChevronsUpDown : accessory === "external" ? ArrowUpRight : null;
  const accessoryNode = AccessoryIcon ? (
    <AccessoryIcon size={ACCESSORY_SIZE} color={colors.labelTertiary} strokeWidth={ACCESSORY_STROKE} />
  ) : null;
  const badge =
    value !== undefined && isValueBadge ? (
      <View
        className="items-center justify-center rounded-full bg-fill-secondary"
        style={{ minHeight: layout.badgeHeight, paddingHorizontal: layout.badgePadX }}
      >
        <Text className="font-sans font-semibold text-footnote text-label-secondary">{value}</Text>
      </View>
    ) : null;
  const belowTitle = isLargeText ? value : undefined;
  const content = (
    <View
      className="flex-row items-center"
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
        <View className="flex-row items-center justify-between" style={{ gap: layout.rowGap }}>
          <Text
            className={clsx("shrink font-sans", TITLE_CLASS[titleVariant], TONE_CLASS[tone])}
            numberOfLines={isLargeText ? undefined : titleLines}
          >
            {label}
          </Text>
          {meta ? <Text className="font-sans text-subhead text-label-secondary">{meta}</Text> : null}
        </View>
        {subtitle ? (
          <Text className="font-sans text-footnote text-label-secondary" numberOfLines={isLargeText ? undefined : subtitleLines}>
            {subtitle}
          </Text>
        ) : null}
        {belowTitle !== undefined ? (
          badge !== null ? (
            <View className="items-start">{badge}</View>
          ) : (
            <Text className="font-sans text-subhead text-label-secondary">{belowTitle}</Text>
          )
        ) : null}
      </View>
      {!isLargeText && badge !== null ? badge : null}
      {!isLargeText && value !== undefined && badge === null ? (
        <Text className="shrink font-sans text-body text-label-secondary" numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {trailing}
      {accessoryNode}
    </View>
  );
  // VoiceOver reads the row as one element: its title and subtitle, then the value ("Theme, System").
  const spokenLabel = accessibilityLabel ?? (subtitle ? `${label}, ${subtitle}` : label);
  const spokenValue = value !== undefined ? { text: value } : undefined;
  if (!onPress && !onLongPress) {
    // A row with its own control (a switch) stays open so the control keeps its own focus.
    if (trailing !== undefined) return <View testID={testID}>{content}</View>;
    return (
      <View testID={testID} accessible accessibilityLabel={spokenLabel} accessibilityValue={spokenValue}>
        {content}
      </View>
    );
  }
  return (
    <ListRowPressable
      onPress={onPress}
      onLongPress={onLongPress}
      testID={testID}
      accessibilityLabel={spokenLabel}
      accessibilityValue={spokenValue}
      accessibilityRole={accessory === "external" ? "link" : "button"}
      highlightColor={colors.fillTertiary}
    >
      {content}
    </ListRowPressable>
  );
}

interface ListRowPressableProps {
  onPress?: () => void;
  onLongPress?: () => void;
  testID?: string;
  accessibilityLabel: string;
  accessibilityValue?: { text: string };
  accessibilityRole: "button" | "link";
  highlightColor: string;
  children: ReactNode;
}
// Press cue of a settings table: the highlight fades in on touch and out on release.
function ListRowPressable({
  onPress,
  onLongPress,
  testID,
  accessibilityLabel,
  accessibilityValue,
  accessibilityRole,
  highlightColor,
  children,
}: ListRowPressableProps): React.ReactElement {
  const pressed = useSharedValue(0);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: pressed.value }));
  return (
    <RNPressable
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={(): void => {
        pressed.value = withTiming(1, { duration: timingsNamed.press, easing: springEasing });
      }}
      onPressOut={(): void => {
        pressed.value = withTiming(0, { duration: baseAnimationDurationMs, easing: springEasing });
      }}
      testID={testID}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={accessibilityValue}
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
