// "Get More Models": the Ollama builds this phone can hold, one card per family with a chip per size, and the download
// confirmation. A build already on the phone is checked; one on its way shows its progress.

import ArrowDown from "lucide-react-native/icons/arrow-down";
import Check from "lucide-react-native/icons/check";
import HardDrive from "lucide-react-native/icons/hard-drive";
import Lock from "lucide-react-native/icons/lock";
import WifiOff from "lucide-react-native/icons/wifi-off";
import React, { useMemo } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { type LucideIcon } from "lucide-react-native";
import { CHIP_INDENT, ChipStatus, FamilyCard, SizeChip } from "@/components/models/FamilyCard";
import { HAIRLINE_ROOM, ModelCard } from "@/components/models/ModelRows";
import { Spinner } from "@/components/ui/Spinner";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { ON_DEVICE_CATALOG } from "@/lib/onDevice/catalog";
import type { OnDeviceDownload } from "@/modules/models/stores/onDeviceDownloads.store";
import type { OnDeviceModelInfo } from "@/lib/onDevice/onDeviceLLM";
import { chipPercent } from "@/modules/models/lib/downloadStatus";
import {
  DEVICE_NOUN,
  formatModelBytes,
  groupLocalModels,
  splitModelName,
} from "@/modules/models/lib/localModels";

interface HowItWorksRowProps {
  icon: LucideIcon;
  title: string;
  text: string;
  isFirst: boolean;
}
function HowItWorksRow({ icon: Icon, title, text, isFirst }: HowItWorksRowProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View
      className="flex-row items-center"
      style={{
        minHeight: 56,
        paddingTop: 8 + (isFirst ? 0 : HAIRLINE_ROOM),
        paddingBottom: 8,
        paddingLeft: 16,
        paddingRight: 14,
        gap: 12,
        borderTopWidth: isFirst ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: colors.separator,
      }}
    >
      <View className="items-center justify-center bg-fill-tertiary" style={{ width: 30, height: 30, borderRadius: 9 }}>
        <Icon size={17} color={colors.foreground} strokeWidth={2} />
      </View>
      <View className="flex-1" style={{ gap: 1 }}>
        <Text className="font-sans font-semibold text-subhead text-foreground">{title}</Text>
        <Text className="font-sans text-footnote text-label-secondary">{text}</Text>
      </View>
    </View>
  );
}

// Apple builds are compacted at install (see `installedSizeEstimate`); Android runs its GGUF as published.
export const IS_COMPACTED = Platform.OS !== "android";

// The curated sizes the phone left out of the list, per family: they need more memory than it has.
function hiddenSizes(family: string, shown: readonly string[]): string[] {
  return ON_DEVICE_CATALOG.map(splitModelName)
    .filter((m) => m.family === family && !shown.includes(m.tag))
    .map((m) => m.tag);
}

export interface OnDeviceLibraryProps {
  // What the registry says this phone can hold (a few requests per curated model; the sheet fetches them).
  catalog: readonly OnDeviceModelInfo[];
  isLoading: boolean;
  installedNames: ReadonlySet<string>;
  downloads: ReadonlyMap<string, OnDeviceDownload>;
  query: string;
  // A fresh download asks first (App Review 4.2.3); the sheet owns the dialog.
  onRequestDownload: (entry: OnDeviceModelInfo) => void;
  onResume: (model: string) => void;
}

export const OnDeviceLibrary = React.memo(function OnDeviceLibrary({
  catalog,
  isLoading,
  installedNames,
  downloads,
  query,
  onRequestDownload,
  onResume,
}: OnDeviceLibraryProps): React.ReactElement {
  const colors = useThemeColors();
  const entries = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return catalog.filter((e) => !needle || e.model.toLowerCase().includes(needle));
  }, [catalog, query]);
  const byName = useMemo(() => new Map(entries.map((e) => [e.model, e])), [entries]);
  const families = useMemo(() => groupLocalModels(entries.map((e) => ({ name: e.model, bytes: e.bytes }))), [entries]);
  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 10 }}>
        {isLoading ? (
          <View className="items-center" style={{ paddingVertical: 32 }}>
            <Spinner size={20} color={colors.labelSecondary} />
          </View>
        ) : families.length === 0 ? (
          <Text className="font-sans text-footnote text-label-secondary text-center" style={{ paddingVertical: 32 }} testID="model-library-empty">
            {query.trim() ? "No downloadable model matches your search." : "No models are available to download right now."}
          </Text>
        ) : (
          families.map((f) => {
            const hidden = hiddenSizes(f.family, f.sizes.map((s) => s.label));
            return (
              <FamilyCard key={f.family} family={f.family} count={f.sizes.length}>
                <View className="flex-row flex-wrap" style={{ gap: 6, paddingLeft: CHIP_INDENT }}>
                  {f.sizes.map((s) => {
                    const entry = byName.get(s.model);
                    const download = downloads.get(s.model);
                    const isInstalled = installedNames.has(s.model);
                    const isRunning = download !== undefined && !download.hasFailed && !download.isPaused;
                    return (
                      <SizeChip
                        key={s.model}
                        label={s.label}
                        tone={isRunning ? "downloading" : download ? "stopped" : isInstalled ? "installed" : "offer"}
                        percent={download ? chipPercent(download) : 0}
                        {...(!isInstalled && !download ? { bytesLabel: formatModelBytes(s.bytes) } : {})}
                        trailing={
                          isInstalled ? (
                            <Check size={14} color={colors.toggleOn} strokeWidth={2.6} />
                          ) : !download ? (
                            <ArrowDown size={13} color={colors.primary} strokeWidth={2.4} />
                          ) : undefined
                        }
                        onPress={
                          isInstalled || isRunning
                            ? undefined
                            : (): void => {
                                if (download) onResume(s.model);
                                else if (entry) onRequestDownload(entry);
                              }
                        }
                        testID={`model-download-${s.label}`}
                      />
                    );
                  })}
                </View>
                {hidden.length > 0 ? (
                  <ChipStatus
                    text={`${hidden.join(", ")} ${hidden.length > 1 ? "are" : "is"} hidden: ${
                      hidden.length > 1 ? "they need" : "it needs"
                    } an iPad or a Mac.`}
                  />
                ) : null}
              </FamilyCard>
            );
          })
        )}
      </View>
      <ModelCard testID="model-how-it-works">
        <HowItWorksRow isFirst icon={Lock} title="Private" text={`Runs on this ${DEVICE_NOUN}. Nothing is sent.`} />
        <HowItWorksRow isFirst={false} icon={WifiOff} title="Works offline" text="No connection or account needed." />
        {IS_COMPACTED ? (
          <HowItWorksRow isFirst={false} icon={HardDrive} title="Smaller once installed" text="Quock compacts each model to about 40%." />
        ) : null}
      </ModelCard>
    </View>
  );
});
