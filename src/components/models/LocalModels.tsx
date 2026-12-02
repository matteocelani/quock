// The picker's Local tab: models on this phone grouped by family, one chip per size. A chip shows what its model is
// doing (ready, in use, preparing, downloading, stopped); a card swipes to remove when it holds a single model.

import React, { useMemo, useRef } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from "react-native-gesture-handler/ReanimatedSwipeable";
import Check from "lucide-react-native/icons/check";
import CircleX from "lucide-react-native/icons/circle-x";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import Trash2 from "lucide-react-native/icons/trash-2";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import type { CloudModel } from "@/modules/models/api/models";
import { Button } from "@/components/ui/Button";
import { Pressable } from "@/components/ui/Pressable";
import { Spinner } from "@/components/ui/Spinner";
import { LibraryLinkCard, PickerNotice } from "@/components/models/PickerStates";
import { showModelMenu } from "@/components/models/modelMenu";
import { componentLayout, iconSize, strokeWidth } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import type { OnDeviceDownload } from "@/modules/models/stores/onDeviceDownloads.store";
import {
  classifyDownloadError,
  downloadPercent,
  formatModelBytes,
  formatProgressBytes,
  groupLocalModels,
  splitModelName,
  type LocalSize,
} from "@/modules/models/lib/localModels";

type ChipState = "ready" | "selected" | "preparing" | "downloading" | "failed";

interface SizeChipProps {
  size: LocalSize;
  state: ChipState;
  download: OnDeviceDownload | undefined;
  onPress: () => void;
  onLongPress?: () => void;
}
function SizeChip({ size, state, download, onPress, onLongPress }: SizeChipProps): React.ReactElement {
  const colors = useThemeColors();
  const isSelected = state === "selected";
  const ink = isSelected ? colors.primaryForeground : colors.foreground;
  const percent = download ? downloadPercent(download.completed, download.total) : 0;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={state === "downloading"}
      accessibilityLabel={`${size.label}${size.bytes > 0 ? `, ${formatModelBytes(size.bytes)}` : ""}`}
      accessibilityState={{ selected: isSelected }}
      testID={`model-chip-${size.model.replace(/:/g, "-")}`}
    >
      <View
        className="flex-row items-center rounded-full"
        style={{
          height: componentLayout.modelPicker.sizeChipHeight,
          paddingHorizontal: componentLayout.modelPicker.sizeChipPadX,
          gap: 4,
          backgroundColor: isSelected ? colors.primary : colors.fillTertiary,
        }}
      >
        {isSelected ? <Check size={13} color={ink} strokeWidth={2.8} /> : null}
        {state === "preparing" ? <Spinner size={13} color={colors.foreground} /> : null}
        {state === "failed" ? <TriangleAlert size={13} color={colors.destructive} strokeWidth={strokeWidth.bold} /> : null}
        <Text className="font-sans font-semibold text-footnote" style={{ color: ink }}>
          {size.label}
        </Text>
        {state === "downloading" ? (
          <>
            <View className="overflow-hidden rounded-full" style={{ width: 34, height: 4, marginHorizontal: 2, backgroundColor: colors.fillSecondary }}>
              <View style={{ width: `${percent}%`, height: 4, backgroundColor: colors.primary }} />
            </View>
            <Text className="font-sans font-medium text-footnote text-primary">{percent}%</Text>
          </>
        ) : size.bytes > 0 && state !== "failed" ? (
          <Text className="font-sans font-medium text-footnote" style={{ color: isSelected ? ink : colors.labelSecondary }}>
            {formatModelBytes(size.bytes)}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

interface DownloadStatusProps {
  model: string;
  download: OnDeviceDownload;
  onResume: (model: string) => void;
}
// What a download is doing under its chip, in the words the native store used when it failed.
function DownloadStatus({ model, download, onResume }: DownloadStatusProps): React.ReactElement {
  const colors = useThemeColors();
  if (!download.hasFailed) {
    return (
      <Text className="font-sans text-caption-1 text-label-secondary">
        {download.total > 0
          ? `Downloading · ${formatProgressBytes(download.completed, download.total)}`
          : "Starting download…"}
      </Text>
    );
  }
  const kind = classifyDownloadError(download.errorMessage);
  const text =
    kind === "other" || download.errorMessage === undefined
      ? download.total > 0
        ? `Download stopped at ${formatProgressBytes(download.completed, download.total)}.`
        : "Download stopped."
      : download.errorMessage;
  const Icon = kind === "storage" ? TriangleAlert : kind === "damaged" ? CircleX : RotateCw;
  const actionLabel = kind === "damaged" ? "Download Again" : kind === "storage" ? "Try Again" : "Resume";
  return (
    <View style={{ gap: 8 }} testID={`model-download-status-${model.replace(/:/g, "-")}`}>
      <View className="flex-row" style={{ gap: 6 }}>
        <Icon size={iconSize.md} color={kind === "other" ? colors.labelSecondary : colors.destructive} strokeWidth={strokeWidth.bold} />
        <Text className="flex-1 font-sans text-footnote text-label-secondary">{text}</Text>
      </View>
      <View className="flex-row flex-wrap" style={{ gap: 8 }}>
        <Button variant="secondary" size="sm" onPress={(): void => onResume(model)}>
          {actionLabel}
        </Button>
        {kind === "storage" ? (
          <Button variant="secondary" size="sm" onPress={(): void => void Linking.openSettings()}>
            Open Settings
          </Button>
        ) : null}
      </View>
    </View>
  );
}

interface RemoveActionProps {
  onPress: () => void;
}
function RemoveAction({ onPress }: RemoveActionProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View className="justify-center" style={{ paddingLeft: 8 }}>
      <Pressable onPress={onPress} accessibilityLabel="Remove" testID="model-swipe-remove">
        <View
          className="items-center justify-center"
          style={{ width: 72, height: 56, borderRadius: 18, gap: 2, backgroundColor: colors.destructive }}
        >
          <Trash2 size={iconSize.xl} color={colors.destructiveForeground} strokeWidth={strokeWidth.bold} />
          <Text className="font-sans font-medium text-caption-1" style={{ color: colors.destructiveForeground }}>
            Remove
          </Text>
        </View>
      </Pressable>
    </View>
  );
}

interface FamilyCardProps {
  family: string;
  sizes: readonly LocalSize[];
  activeName: string | undefined;
  preparingName: string | null;
  downloads: ReadonlyMap<string, OnDeviceDownload>;
  isDefaultMode: boolean;
  onUse: (model: string) => void;
  onSetDefault: (model: string) => void;
  onRemove: (model: string) => void;
  onResume: (model: string) => void;
}
function FamilyCard({
  family,
  sizes,
  activeName,
  preparingName,
  downloads,
  isDefaultMode,
  onUse,
  onSetDefault,
  onRemove,
  onResume,
}: FamilyCardProps): React.ReactElement {
  const colors = useThemeColors();
  const swipeRef = useRef<SwipeableMethods>(null);
  const installed = sizes.filter((s) => !downloads.has(s.model));
  // A card with several models keeps removal in each chip's menu: a swipe could not say which one it means.
  const swipeTarget = sizes.length === 1 && installed.length === 1 ? installed[0] : undefined;
  const stateOf = (size: LocalSize): ChipState => {
    const download = downloads.get(size.model);
    if (download) return download.hasFailed ? "failed" : "downloading";
    if (size.model === activeName) return "selected";
    return size.model === preparingName ? "preparing" : "ready";
  };
  const card = (
    <View
      className="bg-surface-raised-card"
      style={{
        borderRadius: componentLayout.modelPicker.cardRadius,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.separator,
        paddingHorizontal: 14,
        paddingTop: 12,
        paddingBottom: 14,
        gap: 10,
      }}
      testID={`model-family-${family}`}
    >
      <View className="flex-row items-center" style={{ gap: 8 }}>
        <Text className="font-sans font-semibold text-headline text-foreground">{family}</Text>
        <Text className="font-sans font-semibold text-caption-1 text-label-secondary">{sizes.length}</Text>
      </View>
      <View className="flex-row flex-wrap" style={{ gap: 6 }}>
        {sizes.map((size) => {
          const state = stateOf(size);
          const isInstalled = !downloads.has(size.model);
          return (
            <SizeChip
              key={size.model}
              size={size}
              state={state}
              download={downloads.get(size.model)}
              onPress={(): void => {
                if (state === "failed") onResume(size.model);
                else onUse(size.model);
              }}
              onLongPress={
                isInstalled
                  ? (): void =>
                      showModelMenu({
                        title: `${family}:${size.label} · ${formatModelBytes(size.bytes)}`,
                        removeLabel: `Remove “${size.label}”…`,
                        isDefaultMode,
                        onUse: () => onUse(size.model),
                        onSetDefault: () => onSetDefault(size.model),
                        onRemove: () => onRemove(size.model),
                      })
                  : undefined
              }
            />
          );
        })}
      </View>
      {sizes.map((size) => {
        const download = downloads.get(size.model);
        return download ? (
          <DownloadStatus key={size.model} model={size.model} download={download} onResume={onResume} />
        ) : null;
      })}
    </View>
  );
  if (!swipeTarget) return card;
  return (
    <ReanimatedSwipeable
      ref={swipeRef}
      overshootRight={false}
      renderRightActions={(): React.ReactElement => (
        <RemoveAction
          onPress={(): void => {
            swipeRef.current?.close();
            onRemove(swipeTarget.model);
          }}
        />
      )}
    >
      {card}
    </ReanimatedSwipeable>
  );
}

export interface LocalModelsProps {
  installed: readonly CloudModel[];
  downloads: ReadonlyMap<string, OnDeviceDownload>;
  activeName: string | undefined;
  preparingName: string | null;
  // Set when the model this chat used was removed from the phone.
  removedName: string | null;
  freeBytes: number | null;
  query: string;
  isDefaultMode: boolean;
  onUse: (model: CloudModel) => void;
  onSetDefault: (model: CloudModel) => void;
  onRemove: (model: CloudModel) => void;
  onResume: (model: string) => void;
  onOpenLibrary: () => void;
}

export function LocalModels({
  installed,
  downloads,
  activeName,
  preparingName,
  removedName,
  freeBytes,
  query,
  isDefaultMode,
  onUse,
  onSetDefault,
  onRemove,
  onResume,
  onOpenLibrary,
}: LocalModelsProps): React.ReactElement {
  // Installed models plus the ones still arriving: a download is listed where it will live.
  const entries = useMemo<CloudModel[]>(() => {
    const names = new Set(installed.map((m) => m.name));
    const pending = [...downloads.entries()]
      .filter(([name]) => !names.has(name))
      .map(([name, d]): CloudModel => ({ name, isOnDevice: true, bytes: d.total }));
    return [...installed, ...pending];
  }, [installed, downloads]);
  const byName = useMemo(() => new Map(entries.map((m) => [m.name, m])), [entries]);
  const families = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return groupLocalModels(
      entries.filter((m) => !needle || m.name.toLowerCase().includes(needle)),
    );
  }, [entries, query]);
  const resolve = (name: string): CloudModel => byName.get(name) ?? { name, isOnDevice: true };
  const removed = removedName ? splitModelName(removedName) : null;
  return (
    <View style={{ gap: 16 }}>
      {removed ? (
        <PickerNotice
          text={`${removed.tag ? `${removed.family}:${removed.tag}` : removed.family} was removed. Choose a model to keep chatting.`}
        />
      ) : null}
      {families.length > 0 ? (
        <View style={{ gap: 8 }}>
          <View className="flex-row items-center justify-between" style={{ paddingHorizontal: 16 }}>
            <Text className="font-sans font-semibold text-footnote uppercase text-label-secondary">Downloaded</Text>
            {freeBytes !== null ? (
              <Text className="font-sans font-semibold text-footnote uppercase text-label-secondary" testID="model-free-space">
                {formatModelBytes(freeBytes)} free
              </Text>
            ) : null}
          </View>
          <View style={{ gap: 10 }}>
            {families.map((f) => (
              <FamilyCard
                key={f.family}
                family={f.family}
                sizes={f.sizes}
                activeName={activeName}
                preparingName={preparingName}
                downloads={downloads}
                isDefaultMode={isDefaultMode}
                onUse={(name): void => onUse(resolve(name))}
                onSetDefault={(name): void => onSetDefault(resolve(name))}
                onRemove={(name): void => onRemove(resolve(name))}
                onResume={onResume}
              />
            ))}
          </View>
        </View>
      ) : null}
      <LibraryLinkCard
        title="Get more models"
        subtitle="Free, private, work offline"
        onPress={onOpenLibrary}
        testID="model-get-more"
      />
    </View>
  );
}
