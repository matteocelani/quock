// The model sheet, drawn from what it is handed: no network, no stores. `ModelPickerSheet` wires it to the real data and
// the previews feed it mock data, so the same screen can be compared with every frame of the design.

import React, { useRef, useState } from "react";
import { Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import CloudAlert from "lucide-react-native/icons/cloud-alert";
import CloudIcon from "lucide-react-native/icons/cloud";
import CloudOff from "lucide-react-native/icons/cloud-off";
import LogIn from "lucide-react-native/icons/log-in";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import Smartphone from "lucide-react-native/icons/smartphone";
import X from "lucide-react-native/icons/x";
import type { CloudModel } from "@/modules/models/api/models";
import { ChipMenu, useChipMenu, type ChipMenuState } from "@/components/models/ChipMenu";
import { LocalModels, type LocalActions } from "@/components/models/LocalModels";
import {
  CloudRow,
  FilterChip,
  FilterRow,
  InUseCard,
  LocalSearchRow,
  filterLabel,
  useSheetMetrics,
} from "@/components/models/ModelRows";
import { OnDeviceLibrary } from "@/components/models/OnDeviceDownloadSection";
import {
  LibraryLinkCard,
  ModelSkeleton,
  PickerState,
  type PickerStateAction,
} from "@/components/models/PickerStates";
import { AppleIntelligenceCard } from "@/components/models/AppleIntelligenceCard";
import { SearchInput } from "@/components/ui/SearchInput";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Pressable } from "@/components/ui/Pressable";
import { IconButton } from "@/components/ui/IconButton";
import { Sheet } from "@/components/ui/Sheet";
import { ScrollEdgeBlur } from "@/components/ui/ScrollEdgeBlur";
import { Section } from "@/components/ui/Section";
import { SheetHeader } from "@/components/ui/SheetHeader";
import { componentLayout, iconSize } from "@/lib/design/tokens";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import {
  APPLE_INTELLIGENCE_MODEL,
  type AppleIntelligenceState,
} from "@/lib/onDevice/appleIntelligence";
import type { OnDeviceModelInfo } from "@/lib/onDevice/onDeviceLLM";
import { appleIntelligenceModel } from "@/modules/models/lib/appleIntelligenceModel";
import { catalogModel, providerOf } from "@/modules/models/lib/catalog";
import {
  filterCounts,
  matchesQuery,
  type CloudEntry,
  type CloudFilter,
  type CloudList,
} from "@/modules/models/lib/cloudList";
import { normalizeModelName } from "@/modules/models/api/models";
import {
  DEVICE_NOUN,
  describeNoMatches,
  formatModelBytes,
  installedSizeEstimate,
  splitModelName,
} from "@/modules/models/lib/localModels";
import { MODEL_PICKER_SHEET_SNAP } from "@/modules/models/constants";
import type { OnDeviceDownload } from "@/modules/models/stores/onDeviceDownloads.store";

export type PickerTab = "local" | "cloud";
export type CloudStatus = "signedOut" | "loading" | "offline" | "error" | "empty" | "ready";
export type PickerPage = "list" | "library";

export type PickerDialog =
  // One model from its chip's menu, or every size a card holds from its swipe.
  | { kind: "remove"; models: readonly CloudModel[] }
  | { kind: "cancel"; model: string; completedBytes: number }
  | { kind: "download"; entry: OnDeviceModelInfo; isCompacted: boolean };

export interface ModelPickerViewProps {
  visible: boolean;
  onClose: () => void;
  page: PickerPage;
  onPageChange: (page: PickerPage) => void;
  isDefaultMode: boolean;
  tab: PickerTab;
  onTabChange: (tab: PickerTab) => void;
  query: string;
  onQueryChange: (query: string) => void;
  libraryQuery: string;
  onLibraryQueryChange: (query: string) => void;
  // False where the phone cannot run models itself: the sheet is then the cloud list alone.
  isOnDeviceEnabled: boolean;
  activeName: string | undefined;
  // The model just picked, kept checked while the sheet closes.
  confirmingName: string | null;
  cloud: {
    status: CloudStatus;
    list: CloudList;
    filters: readonly CloudFilter[];
    onToggleFilter: (filter: CloudFilter) => void;
    onClearFilters: () => void;
    onRetry: () => void;
    onSignIn: () => void;
  };
  onPickCloud: (model: CloudModel) => void;
  local: {
    installed: readonly CloudModel[];
    downloads: ReadonlyMap<string, OnDeviceDownload>;
    preparingName: string | null;
    removedName: string | null;
    freeBytes: number | null;
    // Downloads stopped for storage whose free space has changed since: they offer Try Again.
    retryable?: ReadonlySet<string>;
    appleState: AppleIntelligenceState;
    actions: Omit<LocalActions, "openMenu">;
  };
  library: {
    catalog: readonly OnDeviceModelInfo[];
    isLoading: boolean;
    onRequestDownload: (entry: OnDeviceModelInfo) => void;
    onResume: (model: string) => void;
    // "Fits this iPhone": on (the default), the sizes this device can't run are left out with a line saying which.
    isFitsOnly?: boolean;
    onToggleFits?: () => void;
  };
  // Previews only: a menu already open, and a list already scrolled (to the end, or by this many points).
  menuOverride?: ChipMenuState | null;
  startsScrolled?: "end" | number;
  // Previews only: the family card whose swipe-to-remove starts open, and a search field focused (keyboard up).
  openSwipeFor?: string;
  focusesSearch?: boolean;
  dialog: PickerDialog | null;
  onDialogConfirm: () => void;
  onDialogDismiss: () => void;
}

function isActive(name: string, activeName: string | undefined, confirming: string | null): boolean {
  const target = normalizeModelName(name);
  return (activeName !== undefined && normalizeModelName(activeName) === target) || confirming === name;
}

function EdgeFade({ edge, color }: { edge: "top" | "bottom"; color: string }): React.ReactElement | null {
  const height = componentLayout.modelPicker.edgeFade[edge];
  return <ScrollEdgeBlur edge={edge} height={height} intensity={0} isFadeOnly fade={{ color, height }} />;
}

const MP = componentLayout.modelPicker;

export function ModelPickerView(props: ModelPickerViewProps): React.ReactElement {
  const { page, tab, query, isDefaultMode, isOnDeviceEnabled, activeName, confirmingName, cloud, local, dialog } = props;
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const m = useSheetMetrics();
  const isLarge = useIsLargeText();
  const chipMenu = useChipMenu();
  const scrollRef = useRef<ScrollView>(null);
  const [isScrolled, setIsScrolled] = useState(props.startsScrolled !== undefined);
  const isLibrary = page === "library";
  const needle = query.trim();
  // A query steps the tabs aside: it searches this phone and the cloud together.
  const isSearching = needle !== "" && isOnDeviceEnabled && !isLibrary;
  const showsCloud = tab === "cloud" || isSearching || !isOnDeviceEnabled;
  const counts = filterCounts(cloud.list.all);
  const hasFilters = cloud.filters.length > 0;
  const isCloudBlocked = cloud.status !== "ready";
  const title = isLibrary ? "Get More Models" : isDefaultMode ? "Default Model" : "Model";
  // The models this phone holds or is fetching. Apple Intelligence belongs to iOS: it counts only on a phone that
  // holds nothing else, so the tab never reads 0 while a model is ready there.
  const heldCount = new Set([
    ...local.installed.filter((i) => i.name !== APPLE_INTELLIGENCE_MODEL).map((i) => i.name),
    ...local.downloads.keys(),
  ]).size;
  const localCount = heldCount === 0 && local.appleState === "available" ? 1 : heldCount;
  const cloudCount =
    cloud.status === "signedOut" || cloud.status === "loading" || cloud.status === "error" || (cloud.status === "offline" && cloud.list.all.length === 0)
      ? null
      : cloud.list.all.length;
  const filterLabels = cloud.filters.map(filterLabel);
  const resetAll = (): void => {
    props.onQueryChange("");
    cloud.onClearFilters();
  };

  const stillWorks = isOnDeviceEnabled ? `Models on this ${DEVICE_NOUN} still work.` : "";
  const localAction: PickerStateAction[] = isOnDeviceEnabled
    ? [{ label: `Use a Model on This ${DEVICE_NOUN}`, icon: Smartphone, onPress: (): void => props.onTabChange("local"), isPrimary: true, testID: "model-use-local" }]
    : [];
  const retry = (isPrimary: boolean): PickerStateAction => ({
    label: "Try Again",
    icon: RotateCw,
    onPress: cloud.onRetry,
    isPrimary,
    testID: "model-retry",
  });
  const lines = (first: string): string[] => (stillWorks ? [first, stillWorks] : [first]);

  const activeEntry: CloudEntry | undefined =
    !hasFilters && needle === "" ? cloud.list.all.find((e) => isActive(e.model.name, activeName, null)) : undefined;
  const renderCloudRows = (entries: readonly CloudEntry[], highlight: string): React.ReactElement[] =>
    entries.map((entry, index) => (
        <CloudRow
          key={entry.model.name}
          entry={entry}
          isFirst={index === 0}
          query={highlight}
          isSelected={isActive(entry.model.name, activeName, confirmingName)}
          onPress={(): void => props.onPickCloud(entry.model)}
        />
    ));

  const noMatches = (isEverywhere: boolean): React.ReactElement => (
    <View
      className="items-center"
      style={{ paddingTop: MP.noMatches.padTop, paddingHorizontal: MP.state.padX, paddingBottom: MP.noMatches.padBottom, gap: MP.state.gap }}
      testID="model-no-matches"
    >
      <Text className="font-sans font-semibold text-headline text-foreground text-center">No models match</Text>
      <Text className="font-sans text-subhead text-label-secondary text-center">{describeNoMatches(query, filterLabels, isEverywhere)}</Text>
      <View style={{ marginTop: MP.noMatches.buttonTop }}>
        <Button variant="plain" size="md" onPress={resetAll} testID="model-reset">
          Show All Models
        </Button>
      </View>
    </View>
  );

  const cloudBody = ((): React.ReactElement => {
    if (cloud.status === "signedOut") {
      return (
        <PickerState
          icon={CloudIcon}
          title="Sign in to use cloud models"
          lines={[`Models on this ${DEVICE_NOUN} work without an account.`]}
          actions={[{ label: "Sign In", icon: LogIn, onPress: cloud.onSignIn, isPrimary: true, testID: "model-sign-in" }]}
          testID="model-signed-out"
        />
      );
    }
    if (cloud.status === "loading") return <ModelSkeleton />;
    if (cloud.status === "offline") {
      return (
        <PickerState
          icon={CloudOff}
          title="You’re offline"
          lines={lines("Cloud models need a connection.")}
          actions={[...localAction, retry(!isOnDeviceEnabled)]}
          testID="model-offline"
        />
      );
    }
    if (cloud.status === "error") {
      return (
        <PickerState
          icon={CloudAlert}
          title="Couldn’t load models"
          lines={lines("Ollama couldn’t be reached this time.")}
          actions={[retry(true), ...localAction.map((a) => ({ ...a, isPrimary: false }))]}
          testID="model-error"
        />
      );
    }
    if (cloud.status === "empty") {
      return (
        <PickerState
          icon={CloudIcon}
          title="No cloud models available"
          // One paragraph: it wraps where the width and the text size put the break.
          lines={[stillWorks ? `Ollama has no cloud models for this account right now. ${stillWorks}` : "Ollama has no cloud models for this account right now."]}
          actions={localAction}
          testID="model-empty"
        />
      );
    }
    if (cloud.list.matches.length === 0) return noMatches(false);
    const hasNoQuery = needle === "" && !hasFilters;
    return (
      <>
        {hasFilters ? (
          <View
            className="flex-row flex-wrap items-center"
            style={{
              paddingHorizontal: componentLayout.listSection.insetX,
              marginTop: -MP.filterSummary.pullUp,
              marginBottom: -MP.filterSummary.pullDown,
              gap: MP.filterSummary.gap,
            }}
          >
            <Text className="font-sans text-footnote text-label-secondary" testID="model-filter-summary">
              {cloud.list.matches.length} of {cloud.list.all.length} models ·
            </Text>
            <Pressable onPress={cloud.onClearFilters} accessibilityLabel="Clear filters" testID="model-filter-clear">
              <Text className="font-sans font-semibold text-footnote text-primary">Clear</Text>
            </Pressable>
          </View>
        ) : null}
        {activeEntry ? <InUseCard entry={activeEntry} label={isDefaultMode ? "Default" : "In use"} /> : null}
        {cloud.list.suggested.length > 0 ? (
          <Section labelGap={m.sectionGap} label="Suggested by Ollama" isRaised hasSeparators={false} testID="model-suggested">
            {renderCloudRows(cloud.list.suggested, "")}
          </Section>
        ) : null}
        {cloud.list.popular.length > 0 ? (
          <Section labelGap={m.sectionGap} label="Popular on Ollama" isRaised hasSeparators={false} testID="model-popular">
            {renderCloudRows(cloud.list.popular, "")}
          </Section>
        ) : null}
        {hasNoQuery ? (
          <Text className="font-sans text-footnote text-label-secondary text-center" testID="model-count-footer">
            {cloud.list.all.length} models on Ollama Cloud
          </Text>
        ) : null}
      </>
    );
  })();

  const searchBody = ((): React.ReactElement => {
    const localMatches = local.installed.filter(
      (i) => i.name !== APPLE_INTELLIGENCE_MODEL && matchesQuery(i.name, needle),
    );
    const appleMatches = Platform.OS === "ios" && matchesQuery("Apple Intelligence", needle);
    const cloudMatches = cloud.list.matches;
    const libraryLink = (
      <LibraryLinkCard
        size="sm"
        title="Search the Ollama library"
        subtitle={`Find “${needle}” models to download`}
        onPress={(): void => {
          props.onLibraryQueryChange(needle);
          props.onPageChange("library");
        }}
        testID="model-search-library"
      />
    );
    if (localMatches.length === 0 && cloudMatches.length === 0 && !appleMatches) {
      return (
        <>
          {noMatches(true)}
          {libraryLink}
        </>
      );
    }
    return (
      <>
        {localMatches.length > 0 || appleMatches ? (
          <Section labelGap={m.sectionGap} label={`On this ${DEVICE_NOUN}`} card={false} testID="model-search-local">
            <View style={{ gap: componentLayout.modelPicker.familyCard.gap }}>
              {appleMatches ? (
                <AppleIntelligenceCard
                  state={local.appleState}
                  isSelected={activeName === APPLE_INTELLIGENCE_MODEL}
                  onUse={(): void => props.onPickCloud(appleIntelligenceModel)}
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
                        isSelected={isActive(model.name, activeName, confirmingName)}
                        isFirst={index === 0}
                        query={needle}
                        onPress={(): void => props.onPickCloud(model)}
                        testID={`model-row-${model.name.replace(/:/g, "-")}`}
                      />
                    );
                  })}
                </Section>
              ) : null}
            </View>
          </Section>
        ) : null}
        {cloudMatches.length > 0 ? (
          <Section labelGap={m.sectionGap} label="Ollama Cloud" isRaised hasSeparators={false} testID="model-search-cloud">
            {renderCloudRows(cloudMatches, needle)}
          </Section>
        ) : null}
        {libraryLink}
      </>
    );
  })();

  const localBody = (
    <LocalModels
      {...local}
      {...local.actions}
      openMenu={chipMenu.open}
      {...(props.openSwipeFor ? { openSwipeFor: props.openSwipeFor } : {})}
      activeName={activeName ?? confirmingName ?? undefined}
      isDefaultMode={isDefaultMode}
      onOpenLibrary={(): void => {
        props.onLibraryQueryChange("");
        props.onPageChange("library");
      }}
    />
  );

  const isFitsOnly = props.library.isFitsOnly ?? true;
  const libraryBody = (
    <>
      <View className="flex-row flex-wrap items-center justify-between" style={{ rowGap: m.filterGap }} testID="model-library-filters">
        <FilterChip
          label={`Fits this ${DEVICE_NOUN}`}
          isOn={isFitsOnly}
          onPress={(): void => props.library.onToggleFits?.()}
          testID="model-library-fits"
        />
        {local.freeBytes !== null ? (
          <Text className="font-sans text-footnote text-label-secondary" style={{ paddingRight: componentLayout.modelPicker.freeSpaceInset }}>
            {formatModelBytes(local.freeBytes)} free
          </Text>
        ) : null}
      </View>
      <OnDeviceLibrary
        catalog={props.library.catalog}
        isLoading={props.library.isLoading}
        installedNames={new Set(local.installed.map((i) => i.name))}
        downloads={local.downloads}
        query={props.libraryQuery}
        isFitsOnly={isFitsOnly}
        onRequestDownload={props.library.onRequestDownload}
        onResume={props.library.onResume}
      />
    </>
  );

  // A state (offline, could not load, no models) sits centred in the room above the home indicator.
  const isCentredState = !isLibrary && !isSearching && showsCloud && isCloudBlocked && cloud.status !== "loading";
  const body = isLibrary ? libraryBody : isSearching ? searchBody : showsCloud ? cloudBody : localBody;

  const controls = isLibrary ? (
    <SearchInput value={props.libraryQuery} onChangeText={props.onLibraryQueryChange} placeholder="Search the Ollama library" testID="model-library-search" />
  ) : (
    <>
      {isOnDeviceEnabled && !isSearching ? (
        <SegmentedControl<PickerTab>
          options={[
            { value: "local", label: "Local", count: localCount, testID: "model-tab-local" },
            { value: "cloud", label: "Cloud", count: cloudCount, testID: "model-tab-cloud" },
          ]}
          value={tab}
          onChange={props.onTabChange}
          testID="model-tabs"
        />
      ) : null}
      <SearchInput
        value={query}
        onChangeText={props.onQueryChange}
        placeholder="Search models"
        isDisabled={showsCloud && isCloudBlocked && !isSearching}
        {...(props.focusesSearch === true ? { autoFocus: true } : {})}
        testID="model-search"
      />
      {(tab === "cloud" || isSearching || !isOnDeviceEnabled) && !isCloudBlocked ? (
        <FilterRow active={cloud.filters} counts={counts} onToggle={cloud.onToggleFilter} />
      ) : null}
    </>
  );

  const dialogOverlay = ((): React.ReactElement => {
    const shortName = (model: string): string => {
      const { family, tag } = splitModelName(model);
      return tag ? `${family}:${tag}` : family;
    };
    if (dialog?.kind === "remove") {
      return (
        <ConfirmDialog
          visible
          title={`Remove ${dialog.models.map((m) => shortName(m.name)).join(" and ")}?`}
          message={`Frees ${formatModelBytes(dialog.models.reduce((sum, m) => sum + (m.bytes ?? 0), 0))} on this ${DEVICE_NOUN}. You can download ${
            dialog.models.length > 1 ? "them" : "it"
          } again at any time.`}
          confirmLabel="Remove"
          destructive
          onConfirm={props.onDialogConfirm}
          onCancel={props.onDialogDismiss}
          testID="model-remove-confirm"
        />
      );
    }
    if (dialog?.kind === "cancel") {
      return (
        <ConfirmDialog
          visible
          title={`Delete the ${formatModelBytes(dialog.completedBytes)} downloaded so far?`}
          message={`${shortName(dialog.model)} stops downloading. You can download it again at any time.`}
          confirmLabel="Delete"
          cancelLabel="Keep Downloading"
          destructive
          actionLayout="stacked"
          titleLines={3}
          onConfirm={props.onDialogConfirm}
          onCancel={props.onDialogDismiss}
          testID="model-cancel-download-confirm"
        />
      );
    }
    if (dialog?.kind === "download") {
      const installed = dialog.isCompacted
        ? `, about ${formatModelBytes(installedSizeEstimate(dialog.entry.bytes, true))} once installed`
        : "";
      return (
        <ConfirmDialog
          visible
          title={`Download ${shortName(dialog.entry.model)}?`}
          message={`${formatModelBytes(dialog.entry.bytes)} download${installed}. Wi‑Fi is recommended.`}
          confirmLabel="Download"
          onConfirm={props.onDialogConfirm}
          onCancel={props.onDialogDismiss}
          testID="model-download-confirm"
        />
      );
    }
    return <></>;
  })();

  return (
    <Sheet
      visible={props.visible}
      onClose={props.onClose}
      snapPoints={[MODEL_PICKER_SHEET_SNAP]}
      padsBottomInset={false}
      isScrimBlurred={false}
      overlays={
        <>
          <ChipMenu menu={props.menuOverride ?? chipMenu.menu} onDismiss={chipMenu.close} />
          {dialogOverlay}
        </>
      }
    >
      <View className="flex-1" style={{ paddingHorizontal: componentLayout.listSection.insetX, gap: m.listGap }}>
        <View style={{ gap: MP.headGap }}>
          <SheetHeader
            title={title}
            isInset={false}
            maxTitleScale={MP.titleMaxScale}
            left={
              <IconButton
                variant="circle"
                icon={isLibrary ? ChevronLeft : X}
                // The chevron draws a step larger than the × (20 against 18), as the frames do.
                {...(isLibrary ? { size: iconSize.xl } : {})}
                onPress={isLibrary ? (): void => props.onPageChange("list") : props.onClose}
                accessibilityLabel={isLibrary ? "Back" : "Close"}
                testID={isLibrary ? "model-library-back" : "model-close"}
              />
            }
          />
          {isDefaultMode && !isLibrary ? (
            <Text className="font-sans text-footnote text-label-secondary text-center" style={{ marginTop: -MP.defaultLinePull }} testID="model-default-explanation">
              Used for new chats. Open chats keep their model.
            </Text>
          ) : null}
        </View>
        {isLarge ? null : controls}
        <View className="flex-1" style={{ marginHorizontal: -componentLayout.listSection.insetX }}>
          <ScrollView
            ref={scrollRef}
            className="flex-1"
            {...(typeof props.startsScrolled === "number" ? { contentOffset: { x: 0, y: props.startsScrolled } } : {})}
            onContentSizeChange={(): void => {
              if (props.startsScrolled === "end") scrollRef.current?.scrollToEnd({ animated: false });
            }}
            contentContainerStyle={{ paddingHorizontal: componentLayout.listSection.insetX, paddingBottom: isCentredState ? insets.bottom : MP.listPadBottom, gap: m.listGap, flexGrow: 1 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            onScroll={(e): void => setIsScrolled(e.nativeEvent.contentOffset.y > 4)}
            scrollEventThrottle={64}
            testID="model-scroll"
          >
            {isLarge ? controls : null}
            {body}
          </ScrollView>
          {/* The list fades into the sheet at its edges, in place of a hard cut. */}
          {isScrolled ? <EdgeFade edge="top" color={colors.surfaceRaised} /> : null}
          <EdgeFade edge="bottom" color={colors.surfaceRaised} />
        </View>
      </View>
    </Sheet>
  );
}

// The line under a model on this phone: what the family is for, said with a capital like any other row.
function localLine(family: string): string | undefined {
  const line = catalogModel(family)?.localSummary;
  return line ? line.charAt(0).toUpperCase() + line.slice(1) : undefined;
}
