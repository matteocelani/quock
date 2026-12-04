// The picker's Local tab: Apple Intelligence, then the models on this phone grouped by family with one chip per size.
// A chip shows what its model is doing (ready, in use, preparing, downloading, paused, stopped); a card swipes to remove
// what it holds, and every chip has a long-press menu, which VoiceOver reads as the chip's actions.

// design: 30-model.html#Model · local
// design: 30-model.html#Model · remove · swipe
// design: 30-model.html#Model · in use removed
// design: 30-model.html#Model · preparing
// design: 30-model.html#Model · download stopped
// design: 30-model.html#Model · not enough storage
// design: 30-model.html#Model · files damaged

import React, { useEffect, useMemo, useRef } from "react";
import { Linking, Platform, Text, View } from "react-native";
import ReanimatedSwipeable, { type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import CircleCheck from "lucide-react-native/icons/circle-check";
import CircleX from "lucide-react-native/icons/circle-x";
import HardDrive from "lucide-react-native/icons/hard-drive";
import Pause from "lucide-react-native/icons/pause";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import Star from "lucide-react-native/icons/star";
import Trash2 from "lucide-react-native/icons/trash-2";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import WifiOff from "lucide-react-native/icons/wifi-off";
import type { CloudModel } from "@/modules/models/api/models";
import { AppleIntelligenceCard } from "@/components/models/AppleIntelligenceCard";
import { useSheetMetrics } from "@/components/models/ModelRows";
import { ChipStatus, FamilyCard, SizeChip, StoppedNote, CHIP_INDENT, type ChipTone } from "@/components/models/FamilyCard";
import type { ChipMenuItem, ChipMenuState } from "@/components/models/ChipMenu";
import { LibraryLinkCard, PickerNotice } from "@/components/models/PickerStates";
import { Pressable } from "@/components/ui/Pressable";
import { Section } from "@/components/patterns/Section";
import { componentLayout, iconSize, strokeWidth } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import {
  APPLE_INTELLIGENCE_MODEL,
  isAppleIntelligenceModel,
  type AppleIntelligenceState,
} from "@/lib/onDevice/appleIntelligence";
import { appleIntelligenceModel } from "@/modules/models/lib/appleIntelligenceModel";
import { describeStoppedDownload, downloadingLine, menuTitle, chipPercent } from "@/modules/models/lib/downloadStatus";
import {
  formatModelBytes,
  groupLocalModels,
  splitModelName,
  type LocalSize,
} from "@/modules/models/lib/localModels";
import type { OnDeviceDownload } from "@/modules/models/stores/onDeviceDownloads.store";

type ViewRef = React.RefObject<React.ElementRef<typeof View> | null>;

export interface LocalActions {
  onUse: (model: CloudModel) => void;
  onSetDefault: (model: CloudModel) => void;
  // One model from its chip's menu, or every size a card holds from its swipe; the sheet asks first.
  onRemove: (models: readonly CloudModel[]) => void;
  onResume: (model: string) => void;
  onPause: (model: string) => void;
  // Asks first ("Delete the 4.3 GB downloaded so far?"); the sheet owns the dialog.
  onCancelDownload: (model: string) => void;
  // Whether the platform can pause a download at all; Android's can only be cancelled.
  canPause: boolean;
  openMenu: (anchor: ViewRef, config: Omit<ChipMenuState, "rect">) => void;
}

// Previews only: how long the swipe waits for the card's layout before it opens.
const SWIPE_OPEN_DELAY_MS = 800;
const SWIPE = componentLayout.modelPicker.swipeAction;

interface RemoveActionProps {
  onPress: () => void;
}
function RemoveAction({ onPress }: RemoveActionProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View style={{ width: SWIPE.width + SWIPE.gap, paddingLeft: SWIPE.gap }}>
      <Pressable onPress={onPress} accessibilityLabel="Remove" testID="model-swipe-remove" className="flex-1">
        <View
          className="flex-1 items-center justify-center bg-destructive"
          style={{ borderRadius: componentLayout.modelPicker.cardRadius, gap: SWIPE.labelGap }}
        >
          <Trash2 size={iconSize.xl} color={colors.destructiveForeground} strokeWidth={strokeWidth.bold} />
          <Text className="font-sans font-semibold text-footnote text-destructive-foreground">Remove</Text>
        </View>
      </Pressable>
    </View>
  );
}

interface FamilyProps extends LocalActions {
  family: string;
  sizes: readonly LocalSize[];
  activeName: string | undefined;
  preparingName: string | null;
  downloads: ReadonlyMap<string, OnDeviceDownload>;
  retryable: ReadonlySet<string> | undefined;
  isDefaultMode: boolean;
  resolve: (name: string) => CloudModel;
  // Previews only: starts with the swipe open.
  isSwipeOpen?: boolean;
}
function LocalFamilyCard(props: FamilyProps): React.ReactElement {
  const { family, sizes, activeName, preparingName, downloads, isDefaultMode, resolve } = props;
  const colors = useThemeColors();
  const m = useSheetMetrics();
  const swipeRef = useRef<SwipeableMethods>(null);
  useEffect(() => {
    if (props.isSwipeOpen !== true) return;
    // Opened once the row has laid out: opened before, it travels the full width instead of the action's.
    const timer = setTimeout(() => swipeRef.current?.openRight(), SWIPE_OPEN_DELAY_MS);
    return (): void => clearTimeout(timer);
  }, [props.isSwipeOpen]);
  // The swipe removes what the card holds on this phone, every size of it (the Remove alert names them); a download
  // still arriving keeps its own Cancel in its chip's menu.
  const swipeTargets = sizes.filter((s) => !downloads.has(s.model)).map((s) => resolve(s.model));

  const chipFor = (size: LocalSize): React.ReactElement => {
    const download = downloads.get(size.model);
    const stopped = download && (download.hasFailed || download.isPaused) ? describeStoppedDownload(size.model, download) : null;
    let tone: ChipTone = "plain";
    if (download) {
      tone = !stopped ? "downloading" : stopped.kind === "storage" ? "storage" : stopped.kind === "damaged" ? "damaged" : "stopped";
    } else if (size.model === activeName) tone = size.model === preparingName ? "preparing" : "selected";
    else if (size.model === preparingName) tone = "preparing";
    const bytesLabel = size.bytes > 0 && tone !== "storage" ? formatModelBytes(size.bytes) : undefined;
    const trailing =
      tone === "storage" ? (
        <TriangleAlert size={m.chipGlyph} color={colors.orange} strokeWidth={strokeWidth.heavy} />
      ) : tone === "damaged" ? (
        <CircleX size={m.chipGlyph} color={colors.destructive} strokeWidth={strokeWidth.heavy} />
      ) : undefined;
    const chipProps = {
      label: size.label,
      tone,
      ...(bytesLabel === undefined || download !== undefined && tone !== "damaged" ? {} : { bytesLabel }),
      percent: download ? chipPercent(download) : 0,
      ...(trailing ? { trailing } : {}),
    };
    const onPress = (): void => {
      if (download) {
        if (stopped) props.onResume(size.model);
        return;
      }
      props.onUse(resolve(size.model));
    };
    const items: ChipMenuItem[] = !download
      ? [
          // The Default Model picker has nothing to "use" a model for: picking it is setting the default.
          ...(isDefaultMode ? [] : [{ label: "Use", icon: CircleCheck, onPress: (): void => props.onUse(resolve(size.model)) }]),
          { label: "Set as Default", icon: Star, onPress: (): void => props.onSetDefault(resolve(size.model)) },
          {
            label: `Remove “${size.label}”…`,
            icon: Trash2,
            tone: "destructive",
            onPress: (): void => props.onRemove([resolve(size.model)]),
          },
        ]
      : [
          ...(stopped
            ? [{ label: "Resume Download", icon: RotateCw, onPress: (): void => props.onResume(size.model) }]
            : props.canPause
              ? [{ label: "Pause Download", icon: Pause, onPress: (): void => props.onPause(size.model) }]
              : []),
          { label: "Cancel Download…", icon: CircleX, tone: "destructive", onPress: (): void => props.onCancelDownload(size.model) },
        ];
    const menu = (anchor: ViewRef): void => {
      props.openMenu(anchor, {
        title: menuTitle(size.model, download, size.bytes),
        chip: <SizeChip isLifted {...chipProps} />,
        items,
      });
    };
    return (
      <SizeChip
        key={size.model}
        {...chipProps}
        onPress={onPress}
        onLongPress={menu}
        actions={items}
        testID={`model-chip-${size.model.replace(/:/g, "-")}`}
      />
    );
  };

  const statusFor = (size: LocalSize): React.ReactElement | null => {
    const download = downloads.get(size.model);
    const testID = `model-download-status-${size.model.replace(/:/g, "-")}`;
    if (download) {
      const stopped = download.hasFailed || download.isPaused ? describeStoppedDownload(size.model, download) : null;
      if (!stopped) return <ChipStatus key={size.model} text={downloadingLine(download, Date.now())} testID={testID} />;
      const isStorage = stopped.kind === "storage";
      const isDamaged = stopped.kind === "damaged";
      // Storage frees outside Quock: Try Again joins once the free space has changed (081), Quock having already tried.
      const canRetry = isStorage && props.retryable?.has(size.model) === true;
      return (
        <StoppedNote
          key={size.model}
          icon={isStorage ? TriangleAlert : isDamaged ? CircleX : stopped.kind === "paused" ? Pause : WifiOff}
          tint={isStorage ? colors.orange : isDamaged ? colors.destructive : colors.labelSecondary}
          text={stopped.text}
          actionLabel={stopped.actionLabel}
          actionIcon={isStorage ? HardDrive : RotateCw}
          onAction={(): void => {
            // iOS has no public link to iPhone Storage; Quock's own page in Settings is as close as an app may go.
            if (isStorage) void Linking.openSettings();
            else props.onResume(size.model);
          }}
          {...(canRetry ? { retry: { label: "Try Again", icon: RotateCw, onPress: (): void => props.onResume(size.model) } } : {})}
          testID={testID}
        />
      );
    }
    if (size.model === preparingName) {
      const { family: f, tag } = splitModelName(size.model);
      return <ChipStatus key={size.model} text={`Preparing ${tag ? `${f}:${tag}` : f} for first use…`} testID="model-preparing" />;
    }
    return null;
  };

  const card = (
    <FamilyCard family={family} count={sizes.length}>
      <View className="flex-row flex-wrap" style={{ gap: componentLayout.modelPicker.chipGap, paddingLeft: CHIP_INDENT }}>
        {sizes.map(chipFor)}
      </View>
      {sizes.map(statusFor)}
    </FamilyCard>
  );
  if (swipeTargets.length === 0) return card;
  return (
    <ReanimatedSwipeable
      ref={swipeRef}
      overshootRight={false}
      renderRightActions={(): React.ReactElement => (
        <RemoveAction
          onPress={(): void => {
            swipeRef.current?.close();
            props.onRemove(swipeTargets);
          }}
        />
      )}
    >
      {card}
    </ReanimatedSwipeable>
  );
}

export interface LocalModelsProps extends LocalActions {
  installed: readonly CloudModel[];
  downloads: ReadonlyMap<string, OnDeviceDownload>;
  activeName: string | undefined;
  preparingName: string | null;
  // Set when the model this chat used was removed from the phone.
  removedName: string | null;
  freeBytes: number | null;
  retryable?: ReadonlySet<string>;
  isDefaultMode: boolean;
  appleState: AppleIntelligenceState;
  onOpenLibrary: () => void;
  openSwipeFor?: string;
}

export function LocalModels(props: LocalModelsProps): React.ReactElement {
  const { installed, downloads, activeName, preparingName, removedName, freeBytes, isDefaultMode, appleState, onOpenLibrary } = props;
  // Installed models plus the ones still arriving: a download is listed where it will live.
  const entries = useMemo<CloudModel[]>(() => {
    const names = new Set(installed.map((m) => m.name));
    const pending = [...downloads.entries()]
      .filter(([name]) => !names.has(name))
      .map(([name, d]): CloudModel => ({ name, isOnDevice: true, bytes: d.total }));
    return [...installed, ...pending].filter((m) => !isAppleIntelligenceModel(m.name));
  }, [installed, downloads]);
  const byName = useMemo(() => new Map(entries.map((m) => [m.name, m])), [entries]);
  const families = useMemo(() => groupLocalModels(entries), [entries]);
  const resolve = (name: string): CloudModel => byName.get(name) ?? { name, isOnDevice: true };
  const removed = removedName ? splitModelName(removedName) : null;
  const m = useSheetMetrics();
  return (
    <View style={{ gap: m.listGap }}>
      {removed ? (
        <PickerNotice text={`${removed.tag ? `${removed.family}:${removed.tag}` : removed.family} was removed. Choose a model to keep chatting.`} />
      ) : null}
      {Platform.OS === "ios" ? (
        <AppleIntelligenceCard
          state={appleState}
          isSelected={activeName === APPLE_INTELLIGENCE_MODEL}
          onUse={(): void => props.onUse(appleIntelligenceModel)}
        />
      ) : null}
      {families.length > 0 ? (
        <Section
          labelGap={m.sectionGap}
          label="Downloaded"
          {...(freeBytes !== null ? { labelAside: `${formatModelBytes(freeBytes)} free` } : {})}
          isAsideLabel
          hasCard={false}
          testID="model-downloaded"
        >
          <View style={{ gap: componentLayout.modelPicker.familyCard.gap }}>
            {families.map((f) => (
              <LocalFamilyCard
                key={f.family}
                {...props}
                family={f.family}
                sizes={f.sizes}
                activeName={activeName}
                preparingName={preparingName}
                downloads={downloads}
                retryable={props.retryable}
                isDefaultMode={isDefaultMode}
                resolve={resolve}
                isSwipeOpen={props.openSwipeFor === f.family}
              />
            ))}
          </View>
        </Section>
      ) : null}
      <LibraryLinkCard title="Get more models" subtitle="Free, private, work offline" onPress={onOpenLibrary} testID="model-get-more" />
    </View>
  );
}
