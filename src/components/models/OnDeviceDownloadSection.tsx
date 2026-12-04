// "Get More Models": the Ollama builds this phone can hold, one card per family with a chip per size, and the download
// confirmation. A build already on the phone is checked; one on its way shows its progress.

// design: 30-model.html#Model · local · get more models

import ArrowDown from "lucide-react-native/icons/arrow-down";
import Check from "lucide-react-native/icons/check";
import HardDrive from "lucide-react-native/icons/hard-drive";
import Lock from "lucide-react-native/icons/lock";
import WifiOff from "lucide-react-native/icons/wifi-off";
import React, { useMemo } from "react";
import { Platform, Text, View } from "react-native";
import { type LucideIcon } from "lucide-react-native";
import { CHIP_INDENT, ChipStatus, FamilyCard, SizeChip } from "@/components/models/FamilyCard";
import { useSheetMetrics } from "@/components/models/ModelRows";
import { ListRow } from "@/components/patterns/ListRow";
import { Section } from "@/components/patterns/Section";
import { Spinner } from "@/components/ui/Spinner";
import { componentLayout, iconSize, strokeWidth } from "@/lib/design/tokens";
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

const MP = componentLayout.modelPicker;

const HOW_IT_WORKS: readonly { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Lock, title: "Private", text: `Runs on this ${DEVICE_NOUN}. Nothing is sent.` },
  { icon: WifiOff, title: "Works offline", text: "No connection or account needed." },
  { icon: HardDrive, title: "Smaller once installed", text: "Quock compacts each model to about 40%." },
];

// Apple builds are compacted at install (see `installedSizeEstimate`); Android runs its GGUF as published.
export const IS_COMPACTED = Platform.OS !== "android";

// The curated sizes the phone left out of the list, per family: they need more memory than it has.
function hiddenSizes(family: string, shown: readonly string[]): string[] {
  return ON_DEVICE_CATALOG.map(splitModelName)
    .filter((m) => m.family === family && !shown.includes(m.tag))
    .map((m) => m.tag);
}

// "4b is hidden: it needs an iPad or a Mac." An iPhone names the bigger devices; anything else says why.
function hiddenLine(hidden: readonly string[]): string {
  const isMany = hidden.length > 1;
  const needs = DEVICE_NOUN === "iPhone" ? "an iPad or a Mac" : `more memory than this ${DEVICE_NOUN} has`;
  return `${hidden.join(", ")} ${isMany ? "are" : "is"} hidden: ${isMany ? "they need" : "it needs"} ${needs}.`;
}

export interface OnDeviceLibraryProps {
  // What the registry says this phone can hold (a few requests per curated model; the sheet fetches them).
  catalog: readonly OnDeviceModelInfo[];
  isLoading: boolean;
  installedNames: ReadonlySet<string>;
  downloads: ReadonlyMap<string, OnDeviceDownload>;
  query: string;
  // On: the sizes this device can't run stay out, with a line under the family saying which. Off: they show, dimmed.
  isFitsOnly: boolean;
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
  isFitsOnly,
  onRequestDownload,
  onResume,
}: OnDeviceLibraryProps): React.ReactElement {
  const colors = useThemeColors();
  const m = useSheetMetrics();
  const entries = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return catalog.filter((e) => !needle || e.model.toLowerCase().includes(needle));
  }, [catalog, query]);
  const byName = useMemo(() => new Map(entries.map((e) => [e.model, e])), [entries]);
  const families = useMemo(() => groupLocalModels(entries.map((e) => ({ name: e.model, bytes: e.bytes }))), [entries]);
  return (
    <View style={{ gap: MP.libraryGap }}>
      <View style={{ gap: MP.familyCard.gap }}>
        {isLoading ? (
          <View className="items-center" style={{ paddingVertical: MP.libraryStatePadY }}>
            <Spinner size={iconSize.xl} color={colors.labelSecondary} />
          </View>
        ) : families.length === 0 ? (
          <Text
            className="font-sans text-footnote text-label-secondary text-center"
            style={{ paddingVertical: MP.libraryStatePadY }}
            testID="model-library-empty"
          >
            {query.trim() ? "No downloadable model matches your search." : "No models are available to download right now."}
          </Text>
        ) : (
          families.map((f) => {
            const hidden = hiddenSizes(f.family, f.sizes.map((s) => s.label));
            return (
              <FamilyCard key={f.family} family={f.family} count={f.sizes.length + (isFitsOnly ? 0 : hidden.length)}>
                <View className="flex-row flex-wrap" style={{ gap: MP.chipGap, paddingLeft: CHIP_INDENT }}>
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
                            <Check size={m.noteGlyph} color={colors.toggleOn} strokeWidth={strokeWidth.strong} />
                          ) : !download ? (
                            <ArrowDown size={m.chipGlyph} color={colors.primary} strokeWidth={strokeWidth.max} />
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
                  {/* TODO(redesign): the native catalogue drops these sizes, so they come without their size and can't be offered. */}
                  {isFitsOnly ? null : hidden.map((tag) => <SizeChip key={tag} label={tag} tone="unfit" testID={`model-unfit-${tag}`} />)}
                </View>
                {isFitsOnly && hidden.length > 0 ? <ChipStatus text={hiddenLine(hidden)} /> : null}
              </FamilyCard>
            );
          })
        )}
      </View>
      <Section isRaised testID="model-how-it-works">
        {HOW_IT_WORKS.filter((row) => IS_COMPACTED || row.icon !== HardDrive).map((row) => (
          <ListRow
            key={row.title}
            icon={row.icon}
            label={row.title}
            subtitle={row.text}
            titleVariant="subhead"
            bodyGap={MP.familyCard.lineGap}
            minHeight={MP.howItWorks.minHeight}
          />
        ))}
      </Section>
    </View>
  );
});
