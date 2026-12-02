// "Get More Models": the Ollama MLX builds this phone can hold, one card per family with a chip per size, and the
// download confirmation. A build already on the phone is checked; one on its way shows its progress.

import ArrowDown from "lucide-react-native/icons/arrow-down";
import Check from "lucide-react-native/icons/check";
import HardDrive from "lucide-react-native/icons/hard-drive";
import Lock from "lucide-react-native/icons/lock";
import WifiOff from "lucide-react-native/icons/wifi-off";
import React, { useMemo } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { type LucideIcon } from "lucide-react-native";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Pressable } from "@/components/ui/Pressable";
import { Spinner } from "@/components/ui/Spinner";
import { componentLayout, iconSize, strokeWidth } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { useListOnDeviceCatalog } from "@/modules/models/hooks/useOnDeviceModels";
import { useCreateOnDeviceModel } from "@/modules/models/hooks/useCreateOnDeviceModel";
import type { OnDeviceDownload } from "@/modules/models/stores/onDeviceDownloads.store";
import type { OnDeviceModelInfo } from "@/lib/onDevice/onDeviceLLM";
import {
  downloadPercent,
  formatModelBytes,
  groupLocalModels,
  installedSizeEstimate,
  splitModelName,
} from "@/modules/models/lib/localModels";

interface LibraryChipProps {
  label: string;
  bytes: number;
  isInstalled: boolean;
  download: OnDeviceDownload | undefined;
  onPress: () => void;
}
function LibraryChip({ label, bytes, isInstalled, download, onPress }: LibraryChipProps): React.ReactElement {
  const colors = useThemeColors();
  const isRunning = download !== undefined && !download.hasFailed;
  return (
    <Pressable
      onPress={onPress}
      disabled={isInstalled || isRunning}
      accessibilityLabel={`${label}, ${isInstalled ? "downloaded" : formatModelBytes(bytes)}`}
      testID={`model-download-${label}`}
    >
      <View
        className="flex-row items-center rounded-full bg-fill-tertiary"
        style={{
          height: componentLayout.modelPicker.sizeChipHeight,
          paddingHorizontal: componentLayout.modelPicker.sizeChipPadX,
          gap: 4,
        }}
      >
        <Text className="font-sans font-semibold text-footnote text-foreground">{label}</Text>
        {isInstalled ? (
          <Check size={13} color={colors.labelSecondary} strokeWidth={2.8} />
        ) : download ? (
          download.hasFailed ? (
            <ArrowDown size={13} color={colors.primary} strokeWidth={2.4} />
          ) : (
            <>
              <View className="overflow-hidden rounded-full" style={{ width: 34, height: 4, marginHorizontal: 2, backgroundColor: colors.fillSecondary }}>
                <View style={{ width: `${downloadPercent(download.completed, download.total)}%`, height: 4, backgroundColor: colors.primary }} />
              </View>
              <Text className="font-sans font-medium text-footnote text-primary">
                {downloadPercent(download.completed, download.total)}%
              </Text>
            </>
          )
        ) : (
          <>
            <Text className="font-sans font-medium text-footnote text-label-secondary">{formatModelBytes(bytes)}</Text>
            <ArrowDown size={13} color={colors.primary} strokeWidth={2.4} />
          </>
        )}
      </View>
    </Pressable>
  );
}

interface HowItWorksRowProps {
  icon: LucideIcon;
  title: string;
  text: string;
}
function HowItWorksRow({ icon: Icon, title, text }: HowItWorksRowProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View className="flex-row items-center" style={{ gap: 12 }}>
      <Icon size={iconSize.xl} color={colors.labelSecondary} strokeWidth={strokeWidth.regular} />
      <View className="flex-1">
        <Text className="font-sans font-semibold text-subhead text-foreground">{title}</Text>
        <Text className="font-sans text-footnote text-label-secondary">{text}</Text>
      </View>
    </View>
  );
}

// Apple builds are compacted at install (see `installedSizeEstimate`); Android runs its GGUF as published.
const IS_COMPACTED = Platform.OS !== "android";

export interface OnDeviceLibraryProps {
  // Fetches the catalogue only while true: a few registry requests per curated model.
  isEnabled: boolean;
  installedNames: ReadonlySet<string>;
  downloads: ReadonlyMap<string, OnDeviceDownload>;
  query: string;
  // A fresh download asks first (App Review 4.2.3); the sheet owns the dialog.
  onRequestDownload: (entry: OnDeviceModelInfo) => void;
  onResume: (model: string) => void;
}

export const OnDeviceLibrary = React.memo(function OnDeviceLibrary({
  isEnabled,
  installedNames,
  downloads,
  query,
  onRequestDownload,
  onResume,
}: OnDeviceLibraryProps): React.ReactElement {
  const colors = useThemeColors();
  const catalogQuery = useListOnDeviceCatalog(isEnabled);
  const entries = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (catalogQuery.data ?? []).filter((e) => !needle || e.model.toLowerCase().includes(needle));
  }, [catalogQuery.data, query]);
  const byName = useMemo(() => new Map(entries.map((e) => [e.model, e])), [entries]);
  const families = useMemo(
    () => groupLocalModels(entries.map((e) => ({ name: e.model, bytes: e.bytes }))),
    [entries],
  );
  return (
    <View style={{ gap: 16 }}>
      {catalogQuery.isLoading ? (
        <View className="items-center" style={{ paddingVertical: 32 }}>
          <Spinner size={20} color={colors.labelSecondary} />
        </View>
      ) : families.length === 0 ? (
        <Text className="font-sans text-footnote text-muted-foreground py-8 text-center" testID="model-library-empty">
          {query.trim() ? "No downloadable model matches your search." : "No models are available to download right now."}
        </Text>
      ) : (
        families.map((f) => (
          <View
            key={f.family}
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
          >
            <View className="flex-row items-center" style={{ gap: 8 }}>
              <Text className="font-sans font-semibold text-headline text-foreground">{f.family}</Text>
              <Text className="font-sans font-semibold text-caption-1 text-label-secondary">{f.sizes.length}</Text>
            </View>
            <View className="flex-row flex-wrap" style={{ gap: 6 }}>
              {f.sizes.map((s) => {
                const entry = byName.get(s.model);
                const download = downloads.get(s.model);
                return (
                  <LibraryChip
                    key={s.model}
                    label={s.label}
                    bytes={s.bytes}
                    isInstalled={installedNames.has(s.model)}
                    download={download}
                    onPress={(): void => {
                      if (download?.hasFailed) onResume(s.model);
                      else if (entry) onRequestDownload(entry);
                    }}
                  />
                );
              })}
            </View>
          </View>
        ))
      )}
      <View style={{ gap: 14, paddingHorizontal: 16, paddingTop: 8 }}>
        <HowItWorksRow icon={Lock} title="Private" text="Runs on this device. Nothing is sent." />
        <HowItWorksRow icon={WifiOff} title="Works offline" text="No connection or account needed." />
        {IS_COMPACTED ? (
          <HowItWorksRow icon={HardDrive} title="Smaller once installed" text="Quock compacts each model to about 40%." />
        ) : null}
      </View>
    </View>
  );
});

export interface OnDeviceDownloadConfirmProps {
  pending: OnDeviceModelInfo | null;
  onDone: () => void;
}

// "gemma4:e4b" rather than the registry tag, which ends in the build suffix.
function shortName(model: string): string {
  const { family, tag } = splitModelName(model);
  return tag ? `${family}:${tag}` : family;
}

// Renders in the sheet's `overlays` slot so it centres against the full display.
export const OnDeviceDownloadConfirm = React.memo(
  function OnDeviceDownloadConfirm({
    pending,
    onDone,
  }: OnDeviceDownloadConfirmProps): React.ReactElement {
    const { pull } = useCreateOnDeviceModel();
    const installedNote =
      pending && IS_COMPACTED
        ? `, about ${formatModelBytes(installedSizeEstimate(pending.bytes, true))} once installed`
        : "";
    return (
      <ConfirmDialog
        visible={pending !== null}
        title={`Download ${pending ? shortName(pending.model) : ""}?`}
        message={
          pending
            ? `${formatModelBytes(pending.bytes)} download${installedNote}. Wi-Fi is recommended.`
            : undefined
        }
        confirmLabel="Download"
        onConfirm={(): void => {
          if (pending) pull(pending.model);
          onDone();
        }}
        onCancel={onDone}
        testID="model-download-confirm"
      />
    );
  },
);
