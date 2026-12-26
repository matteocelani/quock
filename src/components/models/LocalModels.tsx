// The picker's Local tab: Apple Intelligence, then the models on this phone grouped by family with one chip per size.
// A chip shows what its model is doing (ready, in use, preparing, downloading, paused, stopped).

// design: 30-model.html#Model · local
// design: 30-model.html#Model · in use removed

import React, { useMemo } from "react";
import { isIOS } from "@/lib/device/platform";
import type { CloudModel } from "@/modules/models/api/models";
import { AppleIntelligenceCard } from "@/components/models/AppleIntelligenceCard";
import { LocalFamilyCard, type LocalActions } from "@/components/models/LocalFamilyCard";
import { LibraryLinkCard, PickerNotice } from "@/components/models/PickerStates";
import { useSheetMetrics } from "@/lib/design/sheetMetrics";
import { Section } from "@/components/patterns/Section";
import { Stack } from "@/components/ui/Stack";
import { componentLayout } from "@/lib/design/tokens";
import {
  APPLE_INTELLIGENCE_MODEL,
  isAppleIntelligenceModel,
  type AppleIntelligenceState,
} from "@/lib/onDevice/appleIntelligence";
import { APPLE_INTELLIGENCE_CLOUD_MODEL } from "@/modules/models/lib/appleIntelligenceModel";
import { formatModelBytes, groupLocalModels, splitModelName } from "@/modules/models/lib/localModels";
import type { OnDeviceDownload } from "@/modules/models/stores/onDeviceDownloads.store";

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
  // Null where nothing can be downloaded.
  onOpenLibrary: (() => void) | null;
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
  // Apple Intelligence is never removed: its card below says why it cannot answer.
  const removed = removedName && !isAppleIntelligenceModel(removedName) ? splitModelName(removedName) : null;
  const m = useSheetMetrics();
  return (
    <Stack gap={m.listGap}>
      {removed ? (
        <PickerNotice text={`${removed.tag ? `${removed.family}:${removed.tag}` : removed.family} was removed. Choose a model to keep chatting.`} />
      ) : null}
      {isIOS() ? (
        <AppleIntelligenceCard
          state={appleState}
          isSelected={activeName === APPLE_INTELLIGENCE_MODEL}
          onUse={(): void => props.onUse(APPLE_INTELLIGENCE_CLOUD_MODEL)}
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
          <Stack gap={componentLayout.modelPicker.familyCard.gap}>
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
          </Stack>
        </Section>
      ) : null}
      {onOpenLibrary !== null ? (
        <LibraryLinkCard title="Get more models" subtitle="Free, private, work offline" onPress={onOpenLibrary} testID="model-get-more" />
      ) : null}
    </Stack>
  );
}
