// One family on the Local tab: its card with a chip per size and a status line under each that needs one. The card
// swipes to remove what it holds; every chip has a long-press menu, which VoiceOver reads as the chip's actions.

// design: 30-model.html#Model · remove · swipe
// design: 30-model.html#Model · preparing
// design: 30-model.html#Model · download stopped
// design: 30-model.html#Model · not enough storage
// design: 30-model.html#Model · files damaged

import React, { useEffect, useRef } from "react";
import { Linking, View } from "react-native";
import ReanimatedSwipeable, { type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import CircleCheck from "lucide-react-native/icons/circle-check";
import CircleX from "lucide-react-native/icons/circle-x";
import Pause from "lucide-react-native/icons/pause";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import Star from "lucide-react-native/icons/star";
import Trash2 from "lucide-react-native/icons/trash-2";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import WifiOff from "lucide-react-native/icons/wifi-off";
import type { CloudModel } from "@/modules/models/api/models";
import { ChipStatus, FamilyCard, SizeChip, StoppedNote, CHIP_INDENT, type ChipState } from "@/components/models/FamilyCard";
import type { ChipMenuItem, ChipMenuState } from "@/components/models/ChipMenu";
import { useSheetMetrics } from "@/lib/design/sheetMetrics";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import { componentLayout } from "@/lib/design/tokens";
import { settingsFailedToast } from "@/lib/hooks/systemToasts";
import { useToast } from "@/lib/hooks/useToast";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { describeStoppedDownload, downloadingLine, menuTitle, namedLine, chipPercent } from "@/modules/models/lib/downloadStatus";
import { formatModelBytes, splitModelName, type LocalSize } from "@/modules/models/lib/localModels";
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
  openMenu: (anchor: ViewRef, config: Omit<ChipMenuState, "anchor">) => void;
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
        <Stack
          align="center"
          gap={SWIPE.labelGap}
          className="flex-1 justify-center bg-destructive"
          style={{ borderRadius: componentLayout.modelPicker.cardRadius }}
        >
          <Icon icon={Trash2} size="xl" color={colors.destructiveForeground} />
          <Text variant="footnote" weight="semibold" style={{ color: colors.destructiveForeground }}>
            Remove
          </Text>
        </Stack>
      </Pressable>
    </View>
  );
}

export interface LocalFamilyCardProps extends LocalActions {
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
export function LocalFamilyCard(props: LocalFamilyCardProps): React.ReactElement {
  const { family, sizes, activeName, preparingName, downloads, isDefaultMode, resolve } = props;
  const colors = useThemeColors();
  const toast = useToast();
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
    let state: ChipState = "plain";
    if (download) {
      const kind = stopped?.kind;
      state = !stopped ? "downloading" : kind === "storage" || kind === "damaged" || kind === "unsupported" ? kind : "stopped";
    } else if (size.model === activeName) state = size.model === preparingName ? "preparing" : "selected";
    else if (size.model === preparingName) state = "preparing";
    const bytesLabel = size.bytes > 0 && state !== "storage" ? formatModelBytes(size.bytes) : undefined;
    const trailing =
      state === "storage" ? (
        <Icon icon={TriangleAlert} size={m.chipGlyph} color={colors.orange} stroke="heavy" />
      ) : state === "damaged" || state === "unsupported" ? (
        <Icon icon={CircleX} size={m.chipGlyph} tone="destructive" stroke="heavy" />
      ) : undefined;
    const chipProps = {
      label: size.label,
      state,
      ...(bytesLabel === undefined || download !== undefined && state !== "damaged" ? {} : { bytesLabel }),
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
            ? stopped.actionLabel === undefined
              ? []
              : [{ label: "Resume Download", icon: RotateCw, onPress: (): void => props.onResume(size.model) }]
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
        // Nothing a tap could do for a refused build; its menu still cancels it.
        {...(state === "unsupported" ? {} : { onPress })}
        onLongPress={menu}
        actions={items}
        testID={`model-chip-${size.model.replace(/:/g, "-")}`}
      />
    );
  };

  const isOnlyLine = sizes.filter((s) => downloads.has(s.model) || s.model === preparingName).length === 1;
  const statusFor = (size: LocalSize): React.ReactElement | null => {
    const download = downloads.get(size.model);
    const testID = `model-download-status-${size.model.replace(/:/g, "-")}`;
    if (download) {
      const stopped =
        download.hasFailed || download.isPaused
          ? describeStoppedDownload(size.model, download, isOnlyLine ? undefined : size.label)
          : null;
      if (!stopped) {
        const line = downloadingLine(download, Date.now(), downloads.values());
        return <ChipStatus key={size.model} text={namedLine(size.label, line, isOnlyLine)} testID={testID} />;
      }
      const isStorage = stopped.kind === "storage";
      const isBroken = stopped.kind === "damaged" || stopped.kind === "unsupported";
      // Storage frees outside Quock: Try Again joins once the free space has changed (081), Quock having already tried.
      const canRetry = isStorage && props.retryable?.has(size.model) === true;
      return (
        <StoppedNote
          key={size.model}
          icon={isStorage ? TriangleAlert : isBroken ? CircleX : stopped.kind === "paused" ? Pause : WifiOff}
          tint={isStorage ? colors.orange : isBroken ? colors.destructive : colors.labelSecondary}
          text={namedLine(size.label, stopped.text, isOnlyLine)}
          {...(stopped.actionLabel !== undefined ? { actionLabel: stopped.actionLabel } : {})}
          onAction={(): void => {
            // iOS has no public link to iPhone Storage; Quock's own page in Settings is as close as an app may go.
            if (isStorage) {
              Linking.openSettings().catch((err: unknown) => {
                console.warn("LocalFamilyCard: could not open Settings", err);
                toast(settingsFailedToast());
              });
            } else props.onResume(size.model);
          }}
          {...(canRetry ? { retry: { label: "Try Again", onPress: (): void => props.onResume(size.model) } } : {})}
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
      <HStack isWrapping align="stretch" gap={componentLayout.modelPicker.chipGap} style={{ paddingLeft: CHIP_INDENT }}>
        {sizes.map(chipFor)}
      </HStack>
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
