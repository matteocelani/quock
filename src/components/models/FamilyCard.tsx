// One card per model family (Qwen, Google…): the provider's logo, how many sizes there are, and a chip per size. The
// chip is shared by the Local tab and Get More Models; what it shows depends on what the size is doing.

import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { type LucideIcon } from "lucide-react-native";
import Check from "lucide-react-native/icons/check";
import { Pressable } from "@/components/ui/Pressable";
import { ProviderLogo } from "@/components/models/ProviderLogo";
import { useAnchorRef, type ChipMenuItem } from "@/components/models/ChipMenu";
import { Button } from "@/components/ui/Button";
import { cardPadding, useSheetMetrics } from "@/components/models/ModelRows";
import { Spinner } from "@/components/ui/Spinner";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { boxShadow, componentLayout, strokeWidth } from "@/lib/design/tokens";
import { catalogModel, providerOf } from "@/modules/models/lib/catalog";

export interface FamilyCardProps {
  // "qwen3.5": names the provider through the catalog, and the one line after the dot.
  family: string;
  count: number;
  children: React.ReactNode;
}

const CARD = componentLayout.modelPicker.familyCard;
// Chips sit under the title text, not under the logo; the status line a hair further in, as the frames draw it.
export const CHIP_INDENT = CARD.chipIndent;
export const STATUS_INDENT = CARD.statusIndent;

export function FamilyCard({ family, count, children }: FamilyCardProps): React.ReactElement {
  const colors = useThemeColors();
  const provider = providerOf(family);
  const line = catalogModel(family)?.localSummary;
  const name = provider?.label ?? family;
  // Stacked text at accessibility sizes: the tile stays with the first line, as a model row's does.
  const isLarge = useIsLargeText();
  return (
    <View
      className="bg-surface-raised-card"
      style={{
        borderRadius: componentLayout.modelPicker.cardRadius,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.separator,
        ...cardPadding(CARD.padTop, CARD.padX, CARD.padBottom),
        gap: CARD.gap,
      }}
      testID={`model-family-${family}`}
    >
      <View
        className={isLarge ? "flex-row items-start" : "flex-row items-center"}
        style={{ gap: CARD.headGap }}
        accessible
        accessibilityRole="header"
        accessibilityLabel={`${name}, ${count === 1 ? "1 model" : `${count} models`}${line ? `, ${line}` : ""}`}
      >
        <ProviderLogo provider={provider} size="md" />
        <View className="flex-1" style={{ gap: CARD.lineGap }}>
          <View className="flex-row flex-wrap items-center" style={{ columnGap: CARD.titleGap }}>
            <Text className="font-sans font-semibold text-headline text-foreground">{name}</Text>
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
export type ChipTone = "plain" | "selected" | "preparing" | "downloading" | "stopped" | "storage" | "damaged" | "installed" | "offer" | "unfit";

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
  // What its long-press menu offers, read by VoiceOver as the chip's own actions.
  actions?: readonly ChipMenuItem[];
  // Drawn as the lifted copy inside the context menu: raised tile, a shadow, a little taller.
  isLifted?: boolean;
  testID?: string;
}

// What VoiceOver says for a chip: its size, then what it is doing.
function spokenChip(label: string, tone: ChipTone, bytesLabel: string | undefined, percent: number): string {
  const state: Partial<Record<ChipTone, string>> = {
    selected: "in use",
    preparing: "preparing",
    downloading: `downloading, ${percent}%`,
    stopped: `stopped at ${percent}%`,
    storage: "not enough storage",
    damaged: "files damaged",
    installed: "downloaded",
    offer: "download",
    unfit: "too large for this device",
  };
  return [label, bytesLabel, state[tone]].filter((part) => part !== undefined && part !== "").join(", ");
}

export function SizeChip({
  label,
  tone,
  bytesLabel,
  percent = 0,
  trailing,
  onPress,
  onLongPress,
  actions,
  isLifted = false,
  testID,
}: SizeChipProps): React.ReactElement {
  const colors = useThemeColors();
  const anchor = useAnchorRef();
  const m = useSheetMetrics();
  const MP = componentLayout.modelPicker;
  const isOn = tone === "selected" || tone === "preparing";
  const ink = isOn ? colors.primaryForeground : tone === "unfit" ? colors.labelTertiary : colors.foreground;
  const metaInk = isOn ? colors.primaryForeground : colors.labelSecondary;
  const isProgress = tone === "downloading" || tone === "stopped";
  const chip = (
    <View
      ref={anchor}
      className="flex-row items-center rounded-full"
      style={{
        minHeight: m.chipHeight + (isLifted ? MP.liftedChip.grow : 0),
        paddingHorizontal: m.chipPadX + (isLifted ? MP.liftedChip.padGrow : 0),
        gap: MP.sizeChipGap,
        backgroundColor: isLifted ? colors.surfaceRaisedTile : isOn ? colors.primary : tone === "unfit" ? "transparent" : colors.fillTertiary,
        ...(isLifted ? { boxShadow: boxShadow.liftedChip } : {}),
        ...(isLifted || tone === "unfit" ? { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.separator } : {}),
      }}
    >
      {tone === "selected" ? <Check size={m.chipGlyph} color={ink} strokeWidth={strokeWidth.heavy} /> : null}
      {tone === "preparing" ? <Spinner size={m.chipGlyph} color={ink} /> : null}
      <Text className="font-sans font-semibold text-footnote" style={{ color: ink }}>
        {label}
      </Text>
      {isProgress ? (
        <>
          <View
            className="overflow-hidden rounded-full bg-fill-secondary"
            style={{ width: m.chipProgressWidth, height: m.chipProgressHeight, marginHorizontal: MP.chipProgressMargin }}
          >
            <View
              className={tone === "stopped" ? "bg-label-tertiary" : "bg-primary"}
              style={{ width: `${percent}%`, height: m.chipProgressHeight }}
            />
          </View>
          <Text className={tone === "stopped" ? "font-sans font-medium text-footnote text-label-secondary" : "font-sans font-medium text-footnote text-primary"}>
            {percent}%
          </Text>
        </>
      ) : null}
      {tone === "offer" ? (
        <Text className="font-sans font-medium text-footnote text-primary">{bytesLabel}</Text>
      ) : bytesLabel && !isProgress ? (
        <Text className="font-sans font-medium text-footnote" style={{ color: metaInk }}>
          {bytesLabel}
        </Text>
      ) : null}
      {trailing}
    </View>
  );
  if (isLifted) return chip;
  const spoken = spokenChip(label, tone, bytesLabel, percent);
  // A chip nothing can be done with (installed, in the library) is plain information: drawn as is, not dimmed.
  if (onPress === undefined && onLongPress === undefined) {
    return (
      <View accessible accessibilityLabel={spoken} testID={testID}>
        {chip}
      </View>
    );
  }
  const pressable = (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress ? (): void => onLongPress(anchor) : undefined}
      accessibilityLabel={spoken}
      accessibilityState={{ selected: tone === "selected" }}
      testID={testID}
    >
      {chip}
    </Pressable>
  );
  if (actions === undefined || actions.length === 0) return pressable;
  // VoiceOver focuses this wrapper and offers the menu's items as actions; touches still reach the chip under it.
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityState={{ selected: tone === "selected" }}
      accessibilityActions={[{ name: "activate" }, ...actions.map((item, index) => ({ name: `menu-${index}`, label: item.label }))]}
      onAccessibilityAction={(event): void => {
        const name = event.nativeEvent.actionName;
        if (name === "activate") onPress?.();
        else actions[Number(name.replace("menu-", ""))]?.onPress();
      }}
    >
      {pressable}
    </View>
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
  // A second way out beside the first (Try Again once the free space has changed).
  retry?: { label: string; icon: LucideIcon; onPress: () => void };
  testID?: string;
}
const NOTE = componentLayout.modelPicker.stoppedNote;
// Why a download stopped, and the one thing to do about it.
export function StoppedNote({ icon: Icon, tint, text, actionLabel, actionIcon, onAction, retry, testID }: StoppedNoteProps): React.ReactElement {
  const m = useSheetMetrics();
  return (
    <View style={{ paddingLeft: STATUS_INDENT, gap: NOTE.gap }} testID={testID}>
      <View className="flex-row" style={{ gap: NOTE.iconGap }}>
        <View style={{ paddingTop: NOTE.iconTop }}>
          <Icon size={m.noteGlyph} color={tint} strokeWidth={strokeWidth.heavy} />
        </View>
        <Text className="flex-1 font-sans text-footnote text-label-secondary">{text}</Text>
      </View>
      <View className="flex-row flex-wrap" style={{ gap: NOTE.gap }}>
        <Button variant="primary" size="md" icon={actionIcon} onPress={onAction}>
          {actionLabel}
        </Button>
        {retry ? (
          <Button variant="secondary" size="md" icon={retry.icon} onPress={retry.onPress} testID="model-storage-retry">
            {retry.label}
          </Button>
        ) : null}
      </View>
    </View>
  );
}
