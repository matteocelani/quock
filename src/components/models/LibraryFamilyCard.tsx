// One family of "Get More Models" that runs here: a chip per size, each showing what it is doing, and the sizes the
// filter leaves out named under them.

import ArrowDown from "lucide-react-native/icons/arrow-down";
import Check from "lucide-react-native/icons/check";
import CircleX from "lucide-react-native/icons/circle-x";
import React from "react";
import {
  CHIP_INDENT,
  ChipStatus,
  FamilyCard,
  SizeChip,
  type ChipState,
} from "@/components/models/FamilyCard";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { useSheetMetrics } from "@/lib/design/sheetMetrics";
import { componentLayout } from "@/lib/design/tokens";
import { currentIdiom, deviceNoun } from "@/lib/device/idiom";
import { isIOS } from "@/lib/device/platform";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import {
  chipPercent,
  isUnsupported,
} from "@/modules/models/lib/downloadStatus";
import type {
  LibraryCard,
  LibrarySize,
} from "@/modules/models/lib/localLibrary";
import { formatModelBytes } from "@/modules/models/lib/localModels";
import type { OnDeviceDownload } from "@/modules/models/stores/onDeviceDownloads.store";

const MP = componentLayout.modelPicker;

// "4b is hidden: it needs an iPad or a Mac." An iPhone names the bigger devices; anything else says why.
function hiddenLine(hidden: readonly string[]): string {
  const isMany = hidden.length > 1;
  const needs =
    isIOS() && currentIdiom() === "phone"
      ? `an ${deviceNoun("pad")} or a ${deviceNoun("mac")}`
      : `more memory than this ${deviceNoun()} has`;
  return `${hidden.join(", ")} ${isMany ? "are" : "is"} hidden: ${isMany ? "they need" : "it needs"} ${needs}.`;
}

export interface LibraryChipActions {
  installedNames: ReadonlySet<string>;
  downloads: ReadonlyMap<string, OnDeviceDownload>;
  // The build being asked about before its download is offered.
  checkingModel: string | null;
  // A fresh download asks first (App Review 4.2.3); the sheet owns the dialog.
  onRequestDownload: (size: LibrarySize) => void;
  onResume: (model: string) => void;
}

interface LibraryChipProps extends LibraryChipActions {
  size: LibrarySize;
}

function LibraryChip({
  size,
  installedNames,
  downloads,
  checkingModel,
  onRequestDownload,
  onResume,
}: LibraryChipProps): React.ReactElement {
  const colors = useThemeColors();
  const m = useSheetMetrics();
  const { model, label, bytes, isFit } = size;
  const download = downloads.get(model);
  const isRunning =
    download !== undefined && !download.hasFailed && !download.isPaused;
  // What this device already holds comes before whether it fits: a model that is here is never called too big.
  const state: ChipState = isRunning
    ? "downloading"
    : download
      ? isUnsupported(download)
        ? "unsupported"
        : "stopped"
      : installedNames.has(model)
        ? "installed"
        : !isFit
          ? "unfit"
          : checkingModel === model
            ? "checking"
            : "offer";
  const hasBytes =
    bytes !== null &&
    (state === "offer" || state === "checking" || state === "unfit");
  const trailing =
    state === "installed" ? (
      <Icon
        icon={Check}
        size={m.noteGlyph}
        color={colors.toggleOn}
        stroke="strong"
      />
    ) : state === "unsupported" ? (
      <Icon
        icon={CircleX}
        size={m.chipGlyph}
        tone="destructive"
        stroke="heavy"
      />
    ) : state === "offer" ? (
      <Icon icon={ArrowDown} size={m.chipGlyph} tone="accent" stroke="max" />
    ) : state === "checking" ? (
      <Spinner size={m.chipGlyph} color={colors.primary} />
    ) : undefined;
  const onPress =
    state === "stopped"
      ? (): void => onResume(model)
      : state === "offer"
        ? (): void => onRequestDownload(size)
        : undefined;
  return (
    <SizeChip
      label={label}
      state={state}
      percent={download ? chipPercent(download) : 0}
      {...(hasBytes ? { bytesLabel: formatModelBytes(bytes) } : {})}
      trailing={trailing}
      onPress={onPress}
      testID={
        state === "unfit" ? `model-unfit-${label}` : `model-download-${label}`
      }
    />
  );
}

interface LibraryFamilyCardProps extends LibraryChipActions {
  card: LibraryCard;
}

export function LibraryFamilyCard({
  card,
  ...actions
}: LibraryFamilyCardProps): React.ReactElement {
  return (
    <FamilyCard family={card.family} count={card.sizes.length}>
      <HStack
        isWrapping
        align="stretch"
        gap={MP.chipGap}
        style={{ paddingLeft: CHIP_INDENT }}
      >
        {card.sizes.map((size) => (
          <LibraryChip key={size.model} size={size} {...actions} />
        ))}
      </HStack>
      {card.hidden.length > 0 ? (
        <ChipStatus text={hiddenLine(card.hidden)} />
      ) : null}
    </FamilyCard>
  );
}
