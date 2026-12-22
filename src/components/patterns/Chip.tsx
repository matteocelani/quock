// The capsule chip: md toggles a filter (.q-filter-chip, accent when on), xs is a label-only filter, sm states a fact
// (.q-cap); `source` and `disclosure` sit under a reply. With an onPress a filter is a switch and the others are buttons.

import { type LucideIcon } from "lucide-react-native";
import Check from "lucide-react-native/icons/check";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import clsx from "clsx";
import React from "react";
import { View } from "react-native";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { ShimmerText } from "@/components/ui/ShimmerText";
import { Text } from "@/components/ui/Text";
import { useTextScale } from "@/lib/device/textScale";
import { componentLayout } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const C = componentLayout.chip;
const SOURCE = componentLayout.sourceChip;
const DISCLOSURE = componentLayout.thinkingPill;
// 14pt, off the iOS ramp, as the frames set the reasoning pill.
const DISCLOSURE_LABEL = "font-sans font-medium text-base";
const DISCLOSURE_DETAIL = "font-sans text-base";

export type ChipVariant = "filter" | "source" | "disclosure";

export interface ChipProps {
  label: string;
  // The glyph while off; a chip that is on shows a check instead. A source chip without one is the "+N" overflow.
  icon?: LucideIcon;
  // A mark that is not a Lucide glyph, in the glyph's place, and a count after the label: md only, and no caller passes
  // either since the model filters went label-only.
  leading?: React.ReactNode;
  count?: number;
  isOn?: boolean;
  onPress?: () => void;
  size?: "xs" | "sm" | "md";
  // Takes its share of the row, its label centred (the model sheet's three filters, in equal thirds).
  isFilling?: boolean;
  variant?: ChipVariant;
  // disclosure: the glyph's hue (tertiary label otherwise), the words after the label, a label that sweeps while the
  // model works, and whether what it discloses is open.
  tint?: string;
  detail?: string | null;
  isShimmering?: boolean;
  isOpen?: boolean;
  accessibilityLabel?: string;
  testID?: string;
}

function ChipBody({ label, icon, leading, count, isOn = false, size = "md", isFilling = false }: ChipProps): React.ReactElement {
  const colors = useThemeColors();
  const { isLarge } = useTextScale();
  if (size === "xs") {
    const xs = isLarge ? { ...C.xs, ...C.xs.ax } : C.xs;
    return (
      <HStack
        justify={isFilling ? "center" : undefined}
        className={clsx("rounded-full", isOn ? "bg-primary" : "bg-fill-tertiary", isFilling && "grow")}
        style={{ minHeight: xs.height, paddingHorizontal: xs.padX, paddingVertical: isLarge ? C.xs.ax.padY : undefined }}
      >
        {/* Capped as a segmented control's label: past it a word no longer fits its third and would break mid-word. */}
        <Text
          variant="caption1"
          weight="medium"
          cap="control"
          className="shrink text-center"
          style={{ color: isOn ? colors.primaryForeground : colors.foreground }}
        >
          {label}
        </Text>
      </HStack>
    );
  }
  const recipe = size === "sm" ? (isLarge ? C.sm.ax : C.sm) : isLarge ? C.md.ax : C.md;
  const ink = isOn ? colors.primaryForeground : colors.foreground;
  const glyph = isOn ? (
    <Icon icon={Check} size={recipe.icon} stroke="strong" color={ink} />
  ) : (
    (leading ?? (icon ? <Icon icon={icon} size={recipe.icon} stroke="heavy" color={ink} /> : null))
  );
  return (
    <HStack
      className={isOn ? "rounded-full bg-primary" : "rounded-full bg-fill-tertiary"}
      style={{ minHeight: recipe.height, paddingHorizontal: recipe.padX, gap: recipe.gap }}
    >
      {glyph}
      {size === "sm" ? (
        <Text variant="footnote" weight="semibold" style={isLarge ? undefined : { letterSpacing: C.sm.tracking }}>
          {label}
        </Text>
      ) : (
        // A wrapped row gives each chip at most the row's width: past it the label wraps inside the capsule.
        <Text variant="subhead" weight="medium" className="shrink" style={{ color: ink }}>
          {label}
        </Text>
      )}
      {count !== undefined ? (
        <Text variant="subhead" tone="muted" style={isOn ? { color: ink, opacity: C.countOnOpacity } : undefined}>
          {count}
        </Text>
      ) : null}
    </HStack>
  );
}

// 30pt, its glyph side 2pt tighter; the overflow count has no glyph and sits centred.
function SourceChipBody({ label, icon }: ChipProps): React.ReactElement {
  const isOverflow = icon === undefined;
  return (
    <HStack
      gap={SOURCE.gap}
      className="rounded-full bg-fill-tertiary"
      style={
        isOverflow
          ? { minHeight: SOURCE.height, paddingHorizontal: SOURCE.moreInset }
          : { minHeight: SOURCE.height, paddingLeft: SOURCE.padLeft, paddingRight: SOURCE.padRight }
      }
    >
      {icon ? <Icon icon={icon} size={SOURCE.icon} tone="muted" /> : null}
      {isOverflow ? (
        <Text variant="caption1" weight="semibold" tone="muted">
          {label}
        </Text>
      ) : (
        <Text variant="caption1" weight="medium" numberOfLines={1}>
          {label}
        </Text>
      )}
    </HStack>
  );
}

function DisclosureChipBody({ label, icon, tint, detail, isShimmering = false, isOpen = false }: ChipProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <HStack
      gap={DISCLOSURE.gap}
      className="rounded-full bg-fill-tertiary"
      style={{ minHeight: DISCLOSURE.height, paddingLeft: DISCLOSURE.padLeft, paddingRight: DISCLOSURE.padRight }}
    >
      {icon ? <Icon icon={icon} size={DISCLOSURE.icon} stroke="medium" color={tint ?? colors.labelTertiary} /> : null}
      <View>
        <ShimmerText text={label} isActive={isShimmering} className={DISCLOSURE_LABEL} baseColor={colors.mutedForeground} />
      </View>
      {detail ? <ShimmerText text={detail} isActive={false} className={DISCLOSURE_DETAIL} baseColor={colors.labelSecondary} /> : null}
      <Icon icon={isOpen ? ChevronDown : ChevronRight} size="sm" stroke="heavy" color={colors.labelTertiary} />
    </HStack>
  );
}

export function Chip(props: ChipProps): React.ReactElement {
  const { label, count, isOn = false, isOpen = false, isFilling = false, onPress, variant = "filter", accessibilityLabel, testID } = props;
  const body =
    variant === "source" ? <SourceChipBody {...props} /> : variant === "disclosure" ? <DisclosureChipBody {...props} /> : <ChipBody {...props} />;
  if (onPress === undefined) return <View testID={testID}>{body}</View>;
  if (variant !== "filter") {
    return (
      <Pressable
        onPress={onPress}
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={variant === "disclosure" ? { expanded: isOpen } : undefined}
        testID={testID}
      >
        {body}
      </Pressable>
    );
  }
  const filter = (
    <Pressable
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityState={{ checked: isOn }}
      accessibilityLabel={accessibilityLabel ?? (count === undefined ? label : `${label}, ${count}`)}
      testID={testID}
      className={isFilling ? "grow" : "max-w-full"}
    >
      {body}
    </Pressable>
  );
  // A plain view takes the share (flex-1 on the Pressable would collapse its inner view); grow then fills its height.
  return isFilling ? <View className="flex-1">{filter}</View> : filter;
}
