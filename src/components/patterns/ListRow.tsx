// A row of a grouped card: icon tile, title with an optional line under it, a plain value and a trailing accessory.
// Screens reach it through the Row presets; RowFrame owns every preset's geometry and press surface.

import React, { useContext, type ReactNode } from "react";
import { View } from "react-native";
import { type LucideIcon } from "lucide-react-native";
import ArrowUpRight from "lucide-react-native/icons/arrow-up-right";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import ChevronsUpDown from "lucide-react-native/icons/chevrons-up-down";
import { RowFrame } from "@/components/patterns/RowFrame";
import type { RowFrameSize } from "@/components/patterns/rowFrameMetrics";
import { RowSeparatorContext } from "@/components/patterns/Section";
import { HStack } from "@/components/ui/HStack";
import { HueTile } from "@/components/ui/HueTile";
import { Icon } from "@/components/ui/Icon";
import { Text, type TextCap, type TextVariant, type TextWeight } from "@/components/ui/Text";
import type { Tone } from "@/components/ui/vocabulary";
import { useDevice } from "@/lib/device/DeviceProvider";
import { useTextScale } from "@/lib/device/textScale";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout } from "@/lib/design/tokens";

// `muted` is an unavailable row that stays to give its reason: the title steps down to secondary.
export type ListRowTone = Tone;
export type ListRowAccessory = "chevron" | "updown" | "external" | "none";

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
  // Lines the title may take before truncating (two beside a `meta`, which takes its room); accessibility sizes lift it.
  titleLines?: number;
  // Secondary text on the title line's right edge ("Custom"), for a row whose subtitle runs long.
  meta?: string;
  // Lines the subtitle may take (default 2).
  subtitleLines?: number;
  // Where the title and subtitle stop growing at accessibility sizes, for a row inside a compact control (the + panel).
  textCap?: TextCap;
  preset?: "list" | "card" | "fact" | "sheet";
  size?: RowFrameSize;
  testID?: string;
  accessibilityLabel?: string;
}

type ListRowTitleVariant = "body" | "headline" | "subhead";
const TITLE_TYPE: Record<ListRowTitleVariant, { variant: TextVariant; weight?: TextWeight }> = {
  body: { variant: "body" },
  headline: { variant: "headline" },
  subhead: { variant: "subhead", weight: "semibold" },
} as const;

// A muted row nobody can press is read as dimmed, with its reason.
const UNAVAILABLE = { disabled: true } as const;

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
  titleLines,
  meta,
  subtitleLines = 2,
  textCap,
  preset = "list",
  size = "md",
  testID,
  accessibilityLabel,
  ref,
}: ListRowProps & { ref?: React.Ref<View> }): React.ReactElement {
  const colors = useThemeColors();
  const { isLarge: isLargeText } = useTextScale();
  const layout = componentLayout.listSection;
  const ax = layout.ax;
  const { window } = useDevice();
  const isTight = isLargeText && preset === "list" && window.width < ax.narrowPage;
  const hasSeparator = useContext(RowSeparatorContext);
  const tile = isLargeText ? ax.iconTile : layout.iconTile;
  const tileRadius = isLargeText ? ax.iconTileRadius : layout.iconTileRadius;
  const glyphScale = isLargeText ? ax.iconGlyph / layout.iconGlyph : 1;
  const leadingNode =
    leading ??
    (isTight ? null : renderGlyph ? (
      <View
        className="items-center justify-center bg-fill-tertiary"
        style={{ width: tile, height: tile, borderRadius: tileRadius }}
      >
        {renderGlyph(colors.foreground, glyphScale)}
      </View>
    ) : icon && iconTint !== undefined ? (
      <HueTile icon={icon} color={iconTint} box={tile} radius={tileRadius} glyph={isLargeText ? ax.iconGlyph : layout.iconGlyph} />
    ) : icon ? (
      <View
        className="items-center justify-center bg-fill-tertiary"
        style={{ width: tile, height: tile, borderRadius: tileRadius }}
      >
        {/* The settings frames draw row glyphs at 1.9; HueTile draws a tinted one at 2, as AI Data does. */}
        <Icon icon={icon} size={isLargeText ? ax.iconGlyph : layout.iconGlyph} stroke="row" />
      </View>
    ) : null);
  const AccessoryIcon =
    accessory === "chevron" ? ChevronRight : accessory === "updown" ? ChevronsUpDown : accessory === "external" ? ArrowUpRight : null;
  const accessoryNode = AccessoryIcon ? (
    <Icon icon={AccessoryIcon} size="lg" color={colors.labelTertiary} stroke="heavy" />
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
  const title = preset === "fact" ? TITLE_TYPE.subhead : preset === "card" && size !== "sm" ? TITLE_TYPE.headline : TITLE_TYPE.body;
  const valueNode = value === undefined ? undefined : isLargeText ? (
    badge !== null ? <View className="items-start">{badge}</View> : <Text variant="subhead" tone="muted">{value}</Text>
  ) : (
    badge ?? <Text tone="muted" className="shrink" numberOfLines={1}>{value}</Text>
  );
  // VoiceOver reads the row as one element: its title and subtitle, then the value ("Theme, System").
  const spokenLabel = accessibilityLabel ?? (subtitle ? `${label}, ${subtitle}` : label);
  return (
    <RowFrame
      ref={ref}
      preset={preset}
      size={size}
      leading={leadingNode}
      body={
        <>
          <HStack justify="between" style={{ gap: layout.rowGap }}>
            <Text
              variant={title.variant}
              weight={title.weight}
              tone={tone}
              className="shrink"
              numberOfLines={isLargeText ? undefined : (titleLines ?? (meta === undefined ? 1 : 2))}
              {...(textCap !== undefined ? { cap: textCap } : {})}
            >
              {label}
            </Text>
            {meta ? <Text variant="subhead" tone="muted">{meta}</Text> : null}
          </HStack>
          {subtitleNode ??
            (subtitle ? (
              <Text
                variant="footnote"
                tone="muted"
                numberOfLines={isLargeText ? undefined : subtitleLines}
                {...(textCap !== undefined ? { cap: textCap } : {})}
              >
                {subtitle}
              </Text>
            ) : null)}
        </>
      }
      value={isTight && trailing !== undefined ? <View className="items-start">{trailing}</View> : valueNode}
      trailing={<>{isTight ? null : trailing}{accessoryNode}</>}
      separator={hasSeparator ? "full" : "none"}
      isSelected={isSelected}
      onPress={onPress}
      onLongPress={onLongPress}
      isAccessible={trailing === undefined && subtitleNode === undefined}
      testID={testID}
      accessibilityLabel={spokenLabel}
      accessibilityRole={accessory === "external" ? "link" : "button"}
      accessibilityState={
        tone === "muted" && onPress === undefined ? UNAVAILABLE : undefined
      }
      accessibilityValue={value !== undefined ? { text: value } : undefined}
    />
  );
}

export const ListRow = React.memo(ListRowImpl);
