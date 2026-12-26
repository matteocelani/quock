// "Get More Models": the Ollama builds this phone can hold, one card per family with a chip per size. A build already
// on the phone is checked; one on its way shows its progress.

// design: 30-model.html#Model · local · get more models

import ArrowDown from "lucide-react-native/icons/arrow-down";
import Check from "lucide-react-native/icons/check";
import CircleX from "lucide-react-native/icons/circle-x";
import CloudAlert from "lucide-react-native/icons/cloud-alert";
import HardDrive from "lucide-react-native/icons/hard-drive";
import Lock from "lucide-react-native/icons/lock";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import WifiOff from "lucide-react-native/icons/wifi-off";
import React, { useMemo } from "react";
import { type LucideIcon } from "lucide-react-native";
import { CHIP_INDENT, ChipStatus, FamilyCard, SizeChip } from "@/components/models/FamilyCard";
import { useSheetMetrics } from "@/lib/design/sheetMetrics";
import { AsyncContent } from "@/components/patterns/AsyncContent";
import { Row } from "@/components/patterns/Row";
import { Section } from "@/components/patterns/Section";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Stack } from "@/components/ui/Stack";
import { componentLayout } from "@/lib/design/tokens";
import { currentIdiom, deviceNoun } from "@/lib/device/idiom";
import { isIOS } from "@/lib/device/platform";
import { toAsyncStatus } from "@/lib/hooks/asyncStatus";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { ON_DEVICE_CATALOG } from "@/lib/onDevice/catalog";
import type { OnDeviceDownload } from "@/modules/models/stores/onDeviceDownloads.store";
import type { OnDeviceModelInfo } from "@/lib/onDevice/onDeviceLLM";
import { INSTALL_RATIO } from "@/modules/models/constants";
import { chipPercent, isUnsupported } from "@/modules/models/lib/downloadStatus";
import { IS_COMPACTED } from "@/modules/models/lib/modelPicker";
import {
  formatModelBytes,
  groupLocalModels,
  splitModelName,
} from "@/modules/models/lib/localModels";

const MP = componentLayout.modelPicker;

interface HowItWorksRow {
  icon: LucideIcon;
  title: string;
  text: string;
}

const HOW_IT_WORKS = [
  { icon: Lock, title: "Private", text: `Runs on this ${deviceNoun()}. Nothing is sent.` },
  { icon: WifiOff, title: "Works offline", text: "No connection or account needed." },
  {
    icon: HardDrive,
    title: "Smaller once installed",
    text: `Quock compacts each model to about ${Math.round(INSTALL_RATIO * 100)}%.`,
  },
] as const satisfies readonly HowItWorksRow[];

// The curated sizes the phone left out of the list, per family: they need more memory than it has.
function hiddenSizes(family: string, shown: readonly string[]): string[] {
  return ON_DEVICE_CATALOG.map(splitModelName)
    .filter((m) => m.family === family && !shown.includes(m.tag))
    .map((m) => m.tag);
}

// "4b is hidden: it needs an iPad or a Mac." An iPhone names the bigger devices; anything else says why.
function hiddenLine(hidden: readonly string[]): string {
  const isMany = hidden.length > 1;
  const needs =
    isIOS() && currentIdiom() === "phone"
      ? `an ${deviceNoun("pad")} or a ${deviceNoun("mac")}`
      : `more memory than this ${deviceNoun()} has`;
  return `${hidden.join(", ")} ${isMany ? "are" : "is"} hidden: ${isMany ? "they need" : "it needs"} ${needs}.`;
}

export interface OnDeviceLibraryProps {
  // What the registry says this phone can hold (a few requests per curated model; the sheet fetches them).
  catalog: readonly OnDeviceModelInfo[];
  isLoading: boolean;
  // A failed read shows its own state with Try Again, never an empty list.
  error: unknown;
  onRetry: () => void;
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
  error,
  onRetry,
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
    <Stack gap={MP.libraryGap}>
      <Stack gap={MP.familyCard.gap}>
        <AsyncContent
          status={toAsyncStatus({ isLoading, isError: error != null }, catalog.length > 0)}
          data={families}
          error={error}
          retry={onRetry}
          layout="inline"
          loading="spinner"
          failed={(_error, retry) => ({
            icon: CloudAlert,
            title: "Couldn’t load models",
            message: "The Ollama library couldn’t be reached this time.",
            actions: [{ label: "Try Again", icon: RotateCw, onPress: retry, variant: "primary", testID: "model-library-retry" }],
            testID: "model-library-error",
          })}
          empty={{
            message: query.trim() ? "No downloadable model matches your search." : "No models are available to download right now.",
            testID: "model-library-empty",
          }}
          isEmpty={(list) => list.length === 0}
        >
          {(list) => list.map((f) => {
            const hidden = hiddenSizes(f.family, f.sizes.map((s) => s.label));
            return (
              <FamilyCard key={f.family} family={f.family} count={f.sizes.length + (isFitsOnly ? 0 : hidden.length)}>
                <HStack isWrapping align="stretch" gap={MP.chipGap} style={{ paddingLeft: CHIP_INDENT }}>
                  {f.sizes.map((s) => {
                    const entry = byName.get(s.model);
                    const download = downloads.get(s.model);
                    const isInstalled = installedNames.has(s.model);
                    const isRefused = download !== undefined && isUnsupported(download);
                    const isRunning = download !== undefined && !download.hasFailed && !download.isPaused;
                    return (
                      <SizeChip
                        key={s.model}
                        label={s.label}
                        state={isRunning ? "downloading" : isRefused ? "unsupported" : download ? "stopped" : isInstalled ? "installed" : "offer"}
                        percent={download ? chipPercent(download) : 0}
                        {...(!isInstalled && !download ? { bytesLabel: formatModelBytes(s.bytes) } : {})}
                        trailing={
                          isInstalled ? (
                            <Icon icon={Check} size={m.noteGlyph} color={colors.toggleOn} stroke="strong" />
                          ) : isRefused ? (
                            <Icon icon={CircleX} size={m.chipGlyph} tone="destructive" stroke="heavy" />
                          ) : !download ? (
                            <Icon icon={ArrowDown} size={m.chipGlyph} tone="accent" stroke="max" />
                          ) : undefined
                        }
                        onPress={
                          isInstalled || isRunning || isRefused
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
                  {isFitsOnly ? null : hidden.map((tag) => <SizeChip key={tag} label={tag} state="unfit" testID={`model-unfit-${tag}`} />)}
                </HStack>
                {isFitsOnly && hidden.length > 0 ? <ChipStatus text={hiddenLine(hidden)} /> : null}
              </FamilyCard>
            );
          })}
        </AsyncContent>
      </Stack>
      <Section isRaised testID="model-how-it-works">
        {HOW_IT_WORKS.filter((row) => IS_COMPACTED || row.icon !== HardDrive).map((row) => (
          <Row key={row.title} preset="fact" icon={row.icon} label={row.title} subtitle={row.text} />
        ))}
      </Section>
    </Stack>
  );
});
