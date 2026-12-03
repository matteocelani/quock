// One card per model family (Qwen, Google…): the provider's logo, how many sizes there are, and a chip per size. The
// chip is shared by the Local tab and Get More Models; what it shows depends on what the size is doing.

import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { type LucideIcon } from "lucide-react-native";
import Check from "lucide-react-native/icons/check";
import { Pressable } from "@/components/ui/Pressable";
import { ProviderLogo } from "@/components/models/ProviderLogo";
import { useAnchorRef } from "@/components/models/ChipMenu";
import { Button } from "@/components/ui/Button";
import { HAIRLINE_ROOM, useIsLargeText } from "@/components/models/ModelRows";
import { Spinner } from "@/components/ui/Spinner";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout } from "@/lib/design/tokens";
import { catalogModel, providerOf } from "@/modules/models/lib/catalog";

export interface FamilyCardProps {
  // "qwen3.5": names the provider through the catalog, and the one line after the dot.
  family: string;
  count: number;
  children: React.ReactNode;
}

// Chips sit under the title text, not under the logo: 12pt of gap plus the 36pt tile.
export const CHIP_INDENT = 48;
export const STATUS_INDENT = 50;

export function FamilyCard({ family, count, children }: FamilyCardProps): React.ReactElement {
  const colors = useThemeColors();
  const provider = providerOf(family);
  const line = catalogModel(family)?.localSummary;
  return (
    <View
      className="bg-surface-raised-card"
      style={{
        borderRadius: componentLayout.modelPicker.cardRadius,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.separator,
        paddingTop: 12 + HAIRLINE_ROOM,
        paddingBottom: 14 + HAIRLINE_ROOM,
        paddingHorizontal: 14 + HAIRLINE_ROOM,
        gap: 10,
      }}
      testID={`model-family-${family}`}
    >
      <View className="flex-row items-center" style={{ gap: 12 }}>
        <ProviderLogo provider={provider} size="md" />
        <View className="flex-1" style={{ gap: 1 }}>
          <View className="flex-row items-center" style={{ gap: 8 }}>
            <Text className="font-sans font-semibold text-headline text-foreground">{provider?.label ?? family}</Text>
            <Text className="font-sans font-semibold text-caption-1 text-label-secondary">{count}</Text>
          </View>
          <Text className="font-sans text-footnote text-label-secondary">{line ? `${family} · ${line}` : family}</Text>
        </View>
      </View>
      {children}
    </View>
  );
}

// What a chip is doing, which decides its colours and what sits beside the label.
export type ChipTone = "plain" | "selected" | "preparing" | "downloading" | "stopped" | "storage" | "damaged" | "installed" | "offer";

export interface SizeChipProps {
  label: string;
  tone: ChipTone;
  // The size on disk ("1.6 GB"), or what is left to say for the tone.
  bytesLabel?: string;
  percent?: number;
  // An icon after the label: a warning, a check, an arrow.
  trailing?: React.ReactNode;
  onPress?: () => void;
  // Handed the chip's own ref so the menu can lift it from where it sits.
  onLongPress?: (anchor: React.RefObject<React.ElementRef<typeof View> | null>) => void;
  // Drawn as the lifted copy inside the context menu: raised tile, a shadow, a little taller.
  isLifted?: boolean;
  testID?: string;
}

export function SizeChip({ label, tone, bytesLabel, percent = 0, trailing, onPress, onLongPress, isLifted = false, testID }: SizeChipProps): React.ReactElement {
  const colors = useThemeColors();
  const anchor = useAnchorRef();
  const isLarge = useIsLargeText();
  const isOn = tone === "selected" || tone === "preparing";
  const ink = isOn ? colors.primaryForeground : colors.foreground;
  const metaInk = isOn ? colors.primaryForeground : colors.labelSecondary;
  const isProgress = tone === "downloading" || tone === "stopped";
  const chip = (
    <View
      ref={anchor}
      className="flex-row items-center rounded-full"
      style={{
        height: isLifted ? 32 : isLarge ? 44 : componentLayout.modelPicker.sizeChipHeight,
        paddingHorizontal: isLifted ? 13 : isLarge ? 16 : componentLayout.modelPicker.sizeChipPadX,
        gap: 4,
        backgroundColor: isLifted ? colors.surfaceRaisedTile : isOn ? colors.primary : colors.fillTertiary,
        ...(isLifted ? { boxShadow: `0 0 0 0.5px ${colors.separator}, 0 10px 30px rgba(0,0,0,0.18)` } : {}),
      }}
    >
      {tone === "selected" ? <Check size={13} color={ink} strokeWidth={2.8} /> : null}
      {tone === "preparing" ? <Spinner size={13} color={ink} /> : null}
      <Text className="font-sans font-semibold text-footnote" style={{ color: ink }}>
        {label}
      </Text>
      {isProgress ? (
        <>
          <View className="overflow-hidden rounded-full" style={{ width: 34, height: 4, marginHorizontal: 2, backgroundColor: colors.fillSecondary }}>
            <View
              style={{
                width: `${percent}%`,
                height: 4,
                backgroundColor: tone === "stopped" ? colors.labelTertiary : colors.primary,
              }}
            />
          </View>
          <Text
            className="font-sans font-medium text-footnote"
            style={{ color: tone === "stopped" ? colors.labelSecondary : colors.primary }}
          >
            {percent}%
          </Text>
        </>
      ) : null}
      {tone === "offer" ? (
        <Text className="font-sans font-medium text-footnote" style={{ color: colors.primary }}>
          {bytesLabel}
        </Text>
      ) : bytesLabel && !isProgress ? (
        <Text className="font-sans font-medium text-footnote" style={{ color: metaInk }}>
          {bytesLabel}
        </Text>
      ) : null}
      {trailing}
    </View>
  );
  // A chip nothing can be done with (installed, in the library) is plain information: drawn as is, not dimmed.
  if (isLifted) return chip;
  if (onPress === undefined && onLongPress === undefined) {
    return (
      <View accessible accessibilityLabel={`${label}${bytesLabel ? `, ${bytesLabel}` : ""}`} testID={testID}>
        {chip}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress ? (): void => onLongPress(anchor) : undefined}
      disabled={onPress === undefined && onLongPress === undefined}
      accessibilityLabel={`${label}${bytesLabel ? `, ${bytesLabel}` : ""}`}
      accessibilityState={{ selected: tone === "selected" }}
      testID={testID}
    >
      {chip}
    </Pressable>
  );
}

interface ChipStatusProps {
  // A line of text under the chips ("Downloading · …", "Preparing … for first use…").
  text?: string;
  testID?: string;
}
export function ChipStatus({ text, testID }: ChipStatusProps): React.ReactElement | null {
  if (!text) return null;
  return (
    <Text className="font-sans text-caption-1 text-label-secondary" style={{ paddingLeft: STATUS_INDENT }} testID={testID}>
      {text}
    </Text>
  );
}

interface StoppedNoteProps {
  icon: LucideIcon;
  // The icon's colour: orange for storage, destructive for damaged files, secondary for a lost connection.
  tint: string;
  text: string;
  actionLabel: string;
  actionIcon: LucideIcon;
  onAction: () => void;
  testID?: string;
}
// Why a download stopped, and the one thing to do about it.
export function StoppedNote({ icon: Icon, tint, text, actionLabel, actionIcon, onAction, testID }: StoppedNoteProps): React.ReactElement {
  return (
    <View style={{ paddingLeft: STATUS_INDENT, gap: 10 }} testID={testID}>
      <View className="flex-row" style={{ gap: 6 }}>
        <View style={{ paddingTop: 1 }}>
          <Icon size={14} color={tint} strokeWidth={2.2} />
        </View>
        <Text className="flex-1 font-sans text-footnote text-label-secondary">{text}</Text>
      </View>
      <View className="self-start">
        <Button variant="primary" size="md" icon={actionIcon} onPress={onAction}>
          {actionLabel}
        </Button>
      </View>
    </View>
  );
}
