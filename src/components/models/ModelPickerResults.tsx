// The model sheet's lists: the cloud list (filter summary, the row in use, Suggested and More models) and the search
// results across this phone and the cloud, each with its "No models match" state.

import React, { useEffect, useState } from "react";
import type { CloudModel } from "@/modules/models/api/models";
import { AppleIntelligenceCard } from "@/components/models/AppleIntelligenceCard";
import { CloudRow, LocalSearchRow } from "@/components/models/ModelRows";
import { LibraryLinkCard } from "@/components/models/PickerStates";
import { useSheetMetrics } from "@/lib/design/sheetMetrics";
import { Section } from "@/components/patterns/Section";
import { StateView } from "@/components/patterns/StateView";
import { HStack } from "@/components/ui/HStack";
import { Link } from "@/components/ui/Link";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import { componentLayout } from "@/lib/design/tokens";
import { deviceNoun } from "@/lib/device/idiom";
import { APPLE_INTELLIGENCE_MODEL, type AppleIntelligenceState } from "@/lib/onDevice/appleIntelligence";
import { isOnDeviceModelName } from "@/lib/onDevice/onDeviceLLM";
import { normalizeModelName } from "@/modules/models/api/models";
import { FIRST_SCREEN_MS, FIRST_SCREEN_ROWS } from "@/modules/models/constants";
import { APPLE_INTELLIGENCE_CLOUD_MODEL } from "@/modules/models/lib/appleIntelligenceModel";
import { catalogModel, providerOf } from "@/modules/models/lib/catalog";
import type { CloudEntry, CloudList } from "@/modules/models/lib/cloudList";
import { describeNoMatches, formatModelBytes, splitModelName } from "@/modules/models/lib/localModels";

const MP = componentLayout.modelPicker;

export function isActive(name: string, activeName: string | undefined, confirming: string | null): boolean {
  if (confirming === name) return true;
  // A local model and its cloud twin share the bare name, so the side has to match too.
  if (
    activeName === undefined ||
    isOnDeviceModelName(activeName) !== isOnDeviceModelName(name)
  )
    return false;
  return normalizeModelName(activeName) === normalizeModelName(name);
}

// What a list needs to check the model in use and pick another.
export interface PickTarget {
  activeName: string | undefined;
  confirmingName: string | null;
  onPick: (model: CloudModel) => void;
}

// An array, not a component: Section counts its rows.
function cloudRows(entries: readonly CloudEntry[], highlight: string, target: PickTarget): React.ReactElement[] {
  return entries.map((entry, index) => (
    <CloudRow
      key={entry.model.name}
      entry={entry}
      isFirst={index === 0}
      query={highlight}
      isSelected={isActive(entry.model.name, target.activeName, target.confirmingName)}
      onPick={target.onPick}
    />
  ));
}

// How many rows to draw: a screenful while the sheet rises, since every row drawn before it holds it back, then all.
function useRowLimit(): number {
  const [isResting, setIsResting] = useState<boolean>(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsResting(true), FIRST_SCREEN_MS);
    return (): void => clearTimeout(timer);
  }, []);
  return isResting ? Number.POSITIVE_INFINITY : FIRST_SCREEN_ROWS;
}

interface InUseSectionProps {
  entry: CloudEntry;
  // "In use" in a chat's picker; "Default" when the picker edits the default model.
  isDefaultMode: boolean;
  query: string;
  onPick: (model: CloudModel) => void;
}
// The model in use as a row of its own: the lists leave it out, so none of them needs a check to mark it.
function InUseSection({ entry, isDefaultMode, query, onPick }: InUseSectionProps): React.ReactElement {
  const m = useSheetMetrics();
  return (
    <Section labelGap={m.sectionGap} label={isDefaultMode ? "Default" : "In use"} isRaised hasSeparators={false} testID="model-in-use">
      {[<CloudRow key={entry.model.name} entry={entry} isFirst isSelected={false} query={query} onPick={onPick} />]}
    </Section>
  );
}

interface NoMatchesProps {
  query: string;
  filterLabels: readonly string[];
  isEverywhere: boolean;
  onReset: () => void;
}
export function NoMatches({ query, filterLabels, isEverywhere, onReset }: NoMatchesProps): React.ReactElement {
  return (
    <StateView
      layout="inline"
      title="No models match"
      message={describeNoMatches(query, filterLabels, isEverywhere)}
      actions={[{ label: "Show All Models", onPress: onReset, variant: "plain", testID: "model-reset" }]}
      testID="model-no-matches"
    />
  );
}

interface CloudResultsProps {
  list: CloudList;
  target: PickTarget;
  needle: string;
  filterLabels: readonly string[];
  isDefaultMode: boolean;
  onClearFilters: () => void;
  onReset: () => void;
}
export function CloudResults({
  list,
  target,
  needle,
  filterLabels,
  isDefaultMode,
  onClearFilters,
  onReset,
}: CloudResultsProps): React.ReactElement {
  const m = useSheetMetrics();
  const rowLimit = useRowLimit();
  const suggested = list.suggested.slice(0, rowLimit);
  const more = list.more.slice(0, rowLimit - suggested.length);
  if (list.matches.length === 0) return <NoMatches query={needle} filterLabels={filterLabels} isEverywhere={false} onReset={onReset} />;
  const hasFilters = filterLabels.length > 0;
  const hasNoQuery = needle === "" && !hasFilters;
  return (
    <>
      {hasFilters ? (
        <HStack
          isWrapping
          gap={MP.filterSummary.gap}
          style={{
            paddingHorizontal: componentLayout.listSection.insetX,
            marginTop: -MP.filterSummary.pullUp,
            marginBottom: -MP.filterSummary.pullDown,
          }}
        >
          <Text variant="footnote" tone="muted" testID="model-filter-summary">
            {list.matches.length} of {list.all.length} models ·
          </Text>
          <Link onPress={onClearFilters} accessibilityLabel="Clear filters" testID="model-filter-clear">
            Clear
          </Link>
        </HStack>
      ) : null}
      {list.inUse ? <InUseSection entry={list.inUse} isDefaultMode={isDefaultMode} query="" onPick={target.onPick} /> : null}
      {suggested.length > 0 ? (
        <Section labelGap={m.sectionGap} label="Suggested by Ollama" isRaised hasSeparators={false} testID="model-suggested">
          {cloudRows(suggested, "", target)}
        </Section>
      ) : null}
      {more.length > 0 ? (
        <Section labelGap={m.sectionGap} label="More models" isRaised hasSeparators={false} testID="model-more">
          {cloudRows(more, "", target)}
        </Section>
      ) : null}
      {hasNoQuery ? (
        <Text variant="footnote" tone="muted" className="text-center" testID="model-count-footer">
          {list.all.length} models on Ollama Cloud
        </Text>
      ) : null}
    </>
  );
}

interface SearchResultsProps {
  needle: string;
  target: PickTarget;
  localMatches: readonly CloudModel[];
  // The cloud model in use when it matches, shown on its own above the rest; `cloudMatches` leaves it out.
  cloudInUse: CloudEntry | null;
  cloudMatches: readonly CloudEntry[];
  isDefaultMode: boolean;
  // Apple Intelligence answers a search only where iOS offers it.
  hasAppleMatch: boolean;
  appleState: AppleIntelligenceState;
  filterLabels: readonly string[];
  onReset: () => void;
  // Null where nothing can be downloaded.
  onSearchLibrary: (() => void) | null;
}
export function SearchResults({
  needle,
  target,
  localMatches,
  cloudInUse,
  cloudMatches,
  isDefaultMode,
  hasAppleMatch,
  appleState,
  filterLabels,
  onReset,
  onSearchLibrary,
}: SearchResultsProps): React.ReactElement {
  const m = useSheetMetrics();
  const libraryLink =
    onSearchLibrary !== null ? (
      <LibraryLinkCard
        size="sm"
        title="Search the Ollama library"
        subtitle={`Find “${needle}” models to download`}
        onPress={onSearchLibrary}
        testID="model-search-library"
      />
    ) : null;
  if (localMatches.length === 0 && cloudMatches.length === 0 && cloudInUse === null && !hasAppleMatch) {
    return (
      <>
        <NoMatches query={needle} filterLabels={filterLabels} isEverywhere onReset={onReset} />
        {libraryLink}
      </>
    );
  }
  return (
    <>
      {cloudInUse ? <InUseSection entry={cloudInUse} isDefaultMode={isDefaultMode} query={needle} onPick={target.onPick} /> : null}
      {localMatches.length > 0 || hasAppleMatch ? (
        <Section labelGap={m.sectionGap} label={`On this ${deviceNoun()}`} hasCard={false} testID="model-search-local">
          <Stack gap={MP.familyCard.gap}>
            {hasAppleMatch ? (
              <AppleIntelligenceCard
                state={appleState}
                isSelected={target.activeName === APPLE_INTELLIGENCE_MODEL}
                onUse={(): void => target.onPick(APPLE_INTELLIGENCE_CLOUD_MODEL)}
              />
            ) : null}
            {localMatches.length > 0 ? (
              <Section isRaised hasSeparators={false}>
                {localMatches.map((model, index) => {
                  const { family, tag } = splitModelName(model.name);
                  return (
                    <LocalSearchRow
                      key={model.name}
                      family={family}
                      tag={tag}
                      provider={providerOf(family)}
                      detail={model.bytes ? formatModelBytes(model.bytes) : undefined}
                      summary={localLine(family)}
                      isSelected={isActive(model.name, target.activeName, target.confirmingName)}
                      isFirst={index === 0}
                      query={needle}
                      onPress={(): void => target.onPick(model)}
                      testID={`model-row-${model.name.replace(/:/g, "-")}`}
                    />
                  );
                })}
              </Section>
            ) : null}
          </Stack>
        </Section>
      ) : null}
      {cloudMatches.length > 0 ? (
        <Section labelGap={m.sectionGap} label="Ollama Cloud" isRaised hasSeparators={false} testID="model-search-cloud">
          {cloudRows(cloudMatches, needle, target)}
        </Section>
      ) : null}
      {libraryLink}
    </>
  );
}

// The line under a model on this phone: what the family is for, said with a capital like any other row.
function localLine(family: string): string | undefined {
  const line = catalogModel(family)?.localSummary;
  return line ? line.charAt(0).toUpperCase() + line.slice(1) : undefined;
}
