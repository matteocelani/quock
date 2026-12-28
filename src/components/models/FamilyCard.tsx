// One card per model family (Qwen, Google…): the provider's logo, how many sizes there are, and a chip per size. The
// chip is shared by the Local tab and Get More Models; what it shows depends on what the size is doing.

import React from "react";
import { StyleSheet, View } from "react-native";
import { type LucideIcon } from "lucide-react-native";
import Check from "lucide-react-native/icons/check";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import { ProviderLogo } from "@/components/models/ProviderLogo";
import { InlineNote } from "@/components/patterns/InlineNote";
import { Section } from "@/components/patterns/Section";
import { useAnchorRef, type ChipMenuItem } from "@/components/models/ChipMenu";
import { Link } from "@/components/ui/Link";
import { useSheetMetrics } from "@/lib/design/sheetMetrics";
import { Spinner } from "@/components/ui/Spinner";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { boxShadow, componentLayout } from "@/lib/design/tokens";
import { deviceNoun } from "@/lib/device/idiom";
import { useTextScale } from "@/lib/device/textScale";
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
  const provider = providerOf(family);
  const line = catalogModel(family)?.localSummary;
  const name = provider?.label ?? family;
  // Stacked text at accessibility sizes: the tile stays with the first line, as a model row's does.
  const { isLarge } = useTextScale();
  return (
    // The card row's surface: a raised card outlined at a full point, as the frames draw every card in the sheet.
    <Section isRaised hasSeparators={false} testID={`model-family-${family}`}>
      <Stack gap={CARD.gap} style={{ paddingTop: CARD.padTop, paddingHorizontal: CARD.padX, paddingBottom: CARD.padBottom }}>
        <HStack
          align={isLarge ? "start" : "center"}
          gap={CARD.headGap}
          accessible
          accessibilityRole="header"
          accessibilityLabel={`${name}, ${family}, ${count === 1 ? "1 model" : `${count} models`}${line ? `, ${line}` : ""}`}
        >
          <ProviderLogo provider={provider} size="md" />
          <View className="flex-1" style={{ gap: CARD.lineGap }}>
            <HStack isWrapping gap={CARD.titleGap} rowGap={0}>
              <Text variant="headline">{name}</Text>
              <Text variant="caption1" weight="semibold" tone="muted">
                {count}
              </Text>
            </HStack>
            <Text variant="footnote" tone="muted">
              {line ? `${family} · ${line}` : family}
            </Text>
          </View>
        </HStack>
        {children}
      </Stack>
    </Section>
  );
}

// What a chip is doing, which decides its colours and what sits beside the label.
export type ChipState =
  | "plain"
  | "selected"
  | "preparing"
  | "downloading"
  | "stopped"
  | "storage"
  | "damaged"
  | "unsupported"
  | "installed"
  | "offer"
  | "checking"
  | "unfit";

export interface SizeChipProps {
  label: string;
  state: ChipState;
  // The size on disk ("1.6 GB"), or what is left to say for the state.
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

// One wording for a size this device cannot hold: spoken on its chip, and written under the chips.
export function tooBigWords(): string {
  return `too big for this ${deviceNoun()}`;
}

// What VoiceOver says for a chip: its size, then what it is doing.
function spokenChip(label: string, state: ChipState, bytesLabel: string | undefined, percent: number): string {
  const words: Partial<Record<ChipState, string>> = {
    selected: "in use",
    preparing: "preparing",
    downloading: `downloading, ${percent}%`,
    stopped: `stopped at ${percent}%`,
    storage: "not enough storage",
    damaged: "files damaged",
    unsupported: "can't run on this device",
    installed: "downloaded",
    offer: "download",
    checking: "checking",
    // Without a size nobody could check it, so nothing says it is too big.
    unfit: bytesLabel === undefined ? undefined : tooBigWords(),
  };
  return [label, bytesLabel, words[state]].filter((part) => part !== undefined && part !== "").join(", ");
}

export function SizeChip({
  label,
  state,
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
  // The lifted copy is a plain tile whatever the state: in Light the selected chip's white ink vanished on it.
  const isOn = !isLifted && (state === "selected" || state === "preparing");
  const ink = isOn
    ? colors.primaryForeground
    : state === "unfit"
      ? colors.labelSecondary
      : colors.foreground;
  const metaInk = isOn ? colors.primaryForeground : colors.labelSecondary;
  const isProgress = state === "downloading" || state === "stopped";
  const chip = (
    <HStack
      ref={anchor}
      gap={MP.sizeChipGap}
      className="rounded-full"
      style={{
        minHeight: m.chipHeight + (isLifted ? MP.liftedChip.grow : 0),
        paddingHorizontal: m.chipPadX + (isLifted ? MP.liftedChip.padGrow : 0),
        backgroundColor: isLifted ? colors.surfaceRaisedTile : isOn ? colors.primary : state === "unfit" ? "transparent" : colors.fillTertiary,
        ...(isLifted ? { boxShadow: boxShadow.liftedChip } : {}),
        ...(isLifted || state === "unfit" ? { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.separator } : {}),
      }}
    >
      {state === "selected" ? <Icon icon={Check} size={m.chipGlyph} color={ink} stroke="heavy" /> : null}
      {state === "preparing" ? <Spinner size={m.chipGlyph} color={ink} /> : null}
      <Text variant="footnote" weight="semibold" style={{ color: ink }}>
        {label}
      </Text>
      {isProgress ? (
        <>
          <View
            className="overflow-hidden rounded-full bg-fill-secondary"
            style={{ width: m.chipProgressWidth, height: m.chipProgressHeight, marginHorizontal: MP.chipProgressMargin }}
          >
            <View
              className={state === "stopped" ? "bg-label-tertiary" : "bg-primary"}
              style={{ width: `${percent}%`, height: m.chipProgressHeight }}
            />
          </View>
          <Text variant="footnote" weight="medium" tone={state === "stopped" ? "muted" : "accent"}>
            {percent}%
          </Text>
        </>
      ) : null}
      {state === "offer" || state === "checking" ? (
        <Text variant="footnote" weight="medium" tone="accent">
          {bytesLabel}
        </Text>
      ) : bytesLabel && !isProgress ? (
        <Text variant="footnote" weight="medium" style={{ color: metaInk }}>
          {bytesLabel}
        </Text>
      ) : null}
      {trailing}
    </HStack>
  );
  if (isLifted) return chip;
  const spoken = spokenChip(label, state, bytesLabel, percent);
  // A chip nothing can be done with (installed, in the library) is plain information: drawn as is, not dimmed.
  if (onPress === undefined && onLongPress === undefined) {
    return (
      <View
        accessible
        accessibilityLabel={spoken}
        accessibilityState={{
          disabled: state === "unfit",
          busy: state === "checking",
        }}
        testID={testID}
      >
        {chip}
      </View>
    );
  }
  const pressable = (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress ? (): void => onLongPress(anchor) : undefined}
      accessibilityLabel={spoken}
      accessibilityState={{ selected: state === "selected" }}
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
      accessibilityRole={onPress ? "button" : "text"}
      accessibilityLabel={spoken}
      accessibilityState={{ selected: state === "selected" }}
      accessibilityActions={[...(onPress ? [{ name: "activate" }] : []), ...actions.map((item, index) => ({ name: `menu-${index}`, label: item.label }))]}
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
    <Text variant="caption1" tone="muted" style={{ paddingLeft: STATUS_INDENT }} testID={testID}>
      {text}
    </Text>
  );
}

interface StoppedNoteProps {
  icon: LucideIcon;
  // The icon's colour: orange for storage, destructive for damaged files or a refused build, secondary for a lost connection.
  tint: string;
  text: string;
  actionLabel?: string;
  onAction: () => void;
  // A second way out beside the first (Try Again once the free space has changed).
  retry?: { label: string; onPress: () => void };
  testID?: string;
}
const NOTE = componentLayout.modelPicker.stoppedNote;
// Why a download stopped and what to do about it: one line, its links under it lined up with the text, so the card
// stays about as tall as the others.
export function StoppedNote({ icon, tint, text, actionLabel, onAction, retry, testID }: StoppedNoteProps): React.ReactElement {
  const m = useSheetMetrics();
  return (
    <Stack gap={NOTE.gap} style={{ paddingLeft: STATUS_INDENT }} testID={testID}>
      <InlineNote icon={icon} tint={tint} iconSize={m.noteGlyph} glyphTop={NOTE.iconTop} gap={NOTE.iconGap} text={text} isFilling />
      {actionLabel !== undefined ? (
        <HStack isWrapping gap={NOTE.linkGap} style={{ paddingLeft: m.noteGlyph + NOTE.iconGap }}>
          <Link variant="footnote" onPress={onAction} testID="model-note-action">
            {actionLabel}
          </Link>
          {retry ? (
            <Link variant="footnote" onPress={retry.onPress} testID="model-storage-retry">
              {retry.label}
            </Link>
          ) : null}
        </HStack>
      ) : null}
    </Stack>
  );
}
