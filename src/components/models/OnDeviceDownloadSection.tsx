// The picker's "Download to this device" section: Ollama's MLX builds this phone can hold, minus the ones already on it.

import Download from "lucide-react-native/icons/download";
import React, { useMemo } from "react";
import type { CloudModel } from "@/modules/models/api/models";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ListRow } from "@/components/ui/ListRow";
import { Section } from "@/components/ui/Section";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { iconSize, strokeWidth } from "@/lib/design/tokens";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import { formatBytes } from "@/modules/chat/lib/formatBytes";
import { useListOnDeviceCatalog } from "@/modules/models/hooks/useOnDeviceModels";
import { useCreateOnDeviceModel } from "@/modules/models/hooks/useCreateOnDeviceModel";
import {
  useOnDeviceDownloadsStore,
  type OnDeviceDownload,
} from "@/modules/models/stores/onDeviceDownloads.store";
import type { OnDeviceModelInfo } from "@/lib/onDevice/onDeviceLLM";

interface DownloadRowProps {
  entry: OnDeviceModelInfo;
  download: OnDeviceDownload | undefined;
  shouldShowDivider: boolean;
  onPress: () => void;
}

function downloadSubtitle(
  entry: OnDeviceModelInfo,
  download: OnDeviceDownload | undefined,
): string {
  if (!download) return `Download · ${formatBytes(entry.bytes)}`;
  if (download.hasFailed) return "Download stopped · Tap to resume";
  if (download.total <= 0) return "Starting download…";
  const percent = Math.floor((download.completed / download.total) * 100);
  return `Downloading · ${percent}% of ${formatBytes(download.total)}`;
}

// A model Ollama offers as an MLX build that is not on the phone yet; a tap downloads it in place.
function DownloadRow({
  entry,
  download,
  shouldShowDivider,
  onPress,
}: DownloadRowProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <ListRow
      leading={
        <Download
          size={iconSize.md}
          color={colors.mutedForeground}
          strokeWidth={strokeWidth.bold}
        />
      }
      label={formatModelName(entry.model)}
      subtitle={downloadSubtitle(entry, download)}
      onPress={onPress}
      showDivider={shouldShowDivider}
      testID={`model-download-${entry.model.replace(/:/g, "-")}`}
    />
  );
}

export interface OnDeviceDownloadSectionProps {
  // Fetches the catalogue only while true: a few registry requests per curated model.
  isEnabled: boolean;
  // The picker's list, to leave out what is already on the phone.
  models: readonly CloudModel[];
  query: string;
  activeFilters: readonly string[];
  // A fresh download asks first (App Review 4.2.3); the sheet owns the dialog.
  onRequestDownload: (entry: OnDeviceModelInfo) => void;
}

export const OnDeviceDownloadSection = React.memo(
  function OnDeviceDownloadSection({
    isEnabled,
    models,
    query,
    activeFilters,
    onRequestDownload,
  }: OnDeviceDownloadSectionProps): React.ReactElement | null {
    const catalogQuery = useListOnDeviceCatalog(isEnabled);
    const downloads = useOnDeviceDownloadsStore((s) => s.downloads);
    const { pull } = useCreateOnDeviceModel();
    const downloadable = useMemo(() => {
      const installed = new Set(
        models.filter((m) => m.isOnDevice === true).map((m) => m.name),
      );
      const needle = query.trim().toLowerCase();
      return (catalogQuery.data ?? []).filter(
        (entry) =>
          !installed.has(entry.model) &&
          (!needle || entry.model.toLowerCase().includes(needle)) &&
          activeFilters.every((key) => entry.capabilities.includes(key)),
      );
    }, [catalogQuery.data, models, query, activeFilters]);
    if (downloadable.length === 0) return null;
    return (
      <Section label="Download to this device" className="mt-6" isInset>
        {downloadable.map((entry, index) => (
          <DownloadRow
            key={entry.model}
            entry={entry}
            download={downloads.get(entry.model)}
            shouldShowDivider={index < downloadable.length - 1}
            onPress={(): void => {
              const current = downloads.get(entry.model);
              if (current && !current.hasFailed) return;
              // A resume after a failure was already confirmed once; only a fresh download asks.
              if (current?.hasFailed) {
                pull(entry.model);
                return;
              }
              onRequestDownload(entry);
            }}
          />
        ))}
      </Section>
    );
  },
);

export interface OnDeviceDownloadConfirmProps {
  pending: OnDeviceModelInfo | null;
  onDone: () => void;
}

// Renders in the sheet's `overlays` slot so it centres against the full display.
export const OnDeviceDownloadConfirm = React.memo(
  function OnDeviceDownloadConfirm({
    pending,
    onDone,
  }: OnDeviceDownloadConfirmProps): React.ReactElement {
    const { pull } = useCreateOnDeviceModel();
    return (
      <ConfirmDialog
        visible={pending !== null}
        title={`Download ${pending ? formatModelName(pending.model) : ""}?`}
        message={
          pending
            ? `${formatBytes(pending.bytes)} will be downloaded from Ollama and stored on this device. Wi-Fi is recommended.`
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
