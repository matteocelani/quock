// The model sheet, drawn from what it is handed: no network, no stores. `ModelPickerSheet` wires it to the real data and
// the previews feed it mock data, so the same screen can be compared with every frame of the design.

// design: 30-model.html#Model · cloud
// design: 30-model.html#Model · cloud · scrolled
// design: 30-model.html#Model · cloud · searching
// design: 30-model.html#Model · cloud · filtered
// design: 30-model.html#Model · no matches
// design: 30-model.html#Model · loading
// design: 30-model.html#Model · default model
// design: 30-model.html#Model · cloud · AX3

import React from "react";
import { isIOS } from "@/lib/device/platform";
import type { CloudModel } from "@/modules/models/api/models";
import type { PickerDialog, PickerPage, PickerTab } from "@/modules/models/lib/modelPicker";
import { ChipMenu, useChipMenu, type ChipMenuState } from "@/components/models/ChipMenu";
import { filterLabel } from "@/components/models/FilterChips";
import type { LocalActions } from "@/components/models/LocalFamilyCard";
import { LocalModels } from "@/components/models/LocalModels";
import { LibraryFilters, PickerControls, PickerHeader } from "@/components/models/ModelPickerChrome";
import { CloudResults, SearchResults, type PickTarget } from "@/components/models/ModelPickerResults";
import { OnDeviceLibrary } from "@/components/models/OnDeviceDownloadSection";
import { cloudFailedState, noCloudModelsState, signedOutState } from "@/components/models/PickerStates";
import { PickerDialogs } from "@/components/models/PickerDialogs";
import { useSheetMetrics } from "@/lib/design/sheetMetrics";
import { AsyncContent } from "@/components/patterns/AsyncContent";
import { StateView } from "@/components/patterns/StateView";
import { Sheet } from "@/components/layout/Sheet";
import { SheetPage } from "@/components/layout/SheetPage";
import { SearchInput } from "@/components/ui/SearchInput";
import { componentLayout } from "@/lib/design/tokens";
import { useTextScale } from "@/lib/device/textScale";
import type { AsyncStatus } from "@/lib/hooks/asyncStatus";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import {
  APPLE_INTELLIGENCE_MODEL,
  type AppleIntelligenceState,
} from "@/lib/onDevice/appleIntelligence";
import type { OnDeviceModelInfo } from "@/lib/onDevice/onDeviceLLM";
import {
  filterCounts,
  isQueryMatch,
  type CloudFilter,
  type CloudList,
} from "@/modules/models/lib/cloudList";
import type { OnDeviceDownload } from "@/modules/models/stores/onDeviceDownloads.store";

export interface PickerCloudProps {
  // On-device only: the cloud list asks for an account before anything is read.
  isSignedIn: boolean;
  status: AsyncStatus;
  error: unknown;
  list: CloudList;
  filters: readonly CloudFilter[];
  onToggleFilter: (filter: CloudFilter) => void;
  onClearFilters: () => void;
  onRetry: () => void;
  onSignIn: () => void;
}

export interface PickerLocalProps {
  installed: readonly CloudModel[];
  downloads: ReadonlyMap<string, OnDeviceDownload>;
  preparingName: string | null;
  removedName: string | null;
  freeBytes: number | null;
  // Downloads stopped for storage whose free space has changed since: they offer Try Again.
  retryable?: ReadonlySet<string>;
  appleState: AppleIntelligenceState;
  actions: Omit<LocalActions, "openMenu">;
}

export interface PickerLibraryProps {
  catalog: readonly OnDeviceModelInfo[];
  isLoading: boolean;
  error: unknown;
  onRetry: () => void;
  onRequestDownload: (entry: OnDeviceModelInfo) => void;
  onResume: (model: string) => void;
  // "Fits this iPhone": on (the default), the sizes this device can't run are left out with a line saying which.
  isFitsOnly?: boolean;
  onToggleFits?: () => void;
}

export interface ModelPickerViewProps {
  isOpen: boolean;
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
  // False where only Apple Intelligence runs: nothing can be downloaded, so nothing leads to the library.
  isLibraryEnabled: boolean;
  canUseLocalModel: boolean;
  activeName: string | undefined;
  // The model just picked, kept selected while the sheet closes (checked on a local row).
  confirmingName: string | null;
  cloud: PickerCloudProps;
  onPickCloud: (model: CloudModel) => void;
  local: PickerLocalProps;
  library: PickerLibraryProps;
  // Previews only: a menu already open, and a list already scrolled (to the end, or by this many points).
  menuOverride?: ChipMenuState | null;
  startsScrolled?: "end" | number;
  // Previews only: the family card whose swipe-to-remove starts open, and a search field focused (keyboard up).
  openSwipeFor?: string;
  shouldFocusSearch?: boolean;
  dialog: PickerDialog | null;
  onDialogConfirm: () => void;
  onDialogDismiss: () => void;
}

const MP = componentLayout.modelPicker;

export function ModelPickerView(props: ModelPickerViewProps): React.ReactElement {
  const { page, tab, query, isDefaultMode, isOnDeviceEnabled, isLibraryEnabled, activeName, confirmingName, cloud, local, dialog } = props;
  const colors = useThemeColors();
  const m = useSheetMetrics();
  const { isLarge } = useTextScale();
  const chipMenu = useChipMenu();
  const isLibrary = page === "library";
  const needle = query.trim();
  // A query steps the tabs aside: it searches this phone and the cloud together.
  const isSearching = needle !== "" && isOnDeviceEnabled && !isLibrary;
  const isCloudShown = tab === "cloud" || isSearching || !isOnDeviceEnabled;
  const isCloudBlocked = !cloud.isSignedIn || cloud.status !== "ready" || cloud.list.all.length === 0;
  const title = isLibrary ? "Get More Models" : isDefaultMode ? "Default Model" : "Model";
  // The models this phone holds or is fetching. Apple Intelligence belongs to iOS: it counts only on a phone that
  // holds nothing else, so the tab never reads 0 while a model is ready there.
  const heldCount = new Set([
    ...local.installed.filter((i) => i.name !== APPLE_INTELLIGENCE_MODEL).map((i) => i.name),
    ...local.downloads.keys(),
  ]).size;
  const localCount = heldCount === 0 && local.appleState === "available" ? 1 : heldCount;
  // The count shows whenever there is a list to count, even behind a failed refresh.
  const hasNoCount = !cloud.isSignedIn || cloud.status === "loading" || (cloud.status === "error" && cloud.list.all.length === 0);
  const filterLabels = cloud.filters.map(filterLabel);
  const target: PickTarget = { activeName, confirmingName, onPick: props.onPickCloud };
  const resetAll = (): void => {
    props.onQueryChange("");
    cloud.onClearFilters();
  };
  const openLibrary = (libraryQuery: string): void => {
    props.onLibraryQueryChange(libraryQuery);
    props.onPageChange("library");
  };

  const onUseLocal = props.canUseLocalModel ? (): void => props.onTabChange("local") : null;

  const cloudBody = !cloud.isSignedIn ? (
    <StateView layout="sheet" {...signedOutState(cloud.onSignIn)} />
  ) : (
    <AsyncContent
      status={cloud.status}
      data={cloud.list}
      error={cloud.error}
      retry={cloud.onRetry}
      layout="sheet"
      loading="modelList"
      failed={(error, retry) => cloudFailedState(error, retry, onUseLocal)}
      empty={noCloudModelsState(onUseLocal)}
      isEmpty={(list) => list.all.length === 0}
    >
      {(list) => (
        <CloudResults
          list={list}
          target={target}
          needle={needle}
          filterLabels={filterLabels}
          isDefaultMode={isDefaultMode}
          onClearFilters={cloud.onClearFilters}
          onReset={resetAll}
        />
      )}
    </AsyncContent>
  );

  const searchBody = (
    <SearchResults
      needle={needle}
      target={target}
      localMatches={local.installed.filter((i) => i.name !== APPLE_INTELLIGENCE_MODEL && isQueryMatch(i.name, needle))}
      cloudInUse={cloud.list.inUse}
      cloudMatches={[...cloud.list.suggested, ...cloud.list.more]}
      isDefaultMode={isDefaultMode}
      hasAppleMatch={isIOS() && isQueryMatch("Apple Intelligence", needle)}
      appleState={local.appleState}
      filterLabels={filterLabels}
      onReset={resetAll}
      onSearchLibrary={isLibraryEnabled ? (): void => openLibrary(needle) : null}
    />
  );

  const localBody = (
    <LocalModels
      {...local}
      {...local.actions}
      openMenu={chipMenu.open}
      {...(props.openSwipeFor ? { openSwipeFor: props.openSwipeFor } : {})}
      activeName={activeName ?? confirmingName ?? undefined}
      isDefaultMode={isDefaultMode}
      onOpenLibrary={isLibraryEnabled ? (): void => openLibrary("") : null}
    />
  );

  const isFitsOnly = props.library.isFitsOnly ?? true;
  const libraryBody = (
    <>
      <LibraryFilters isFitsOnly={isFitsOnly} onToggleFits={(): void => props.library.onToggleFits?.()} freeBytes={local.freeBytes} />
      <OnDeviceLibrary
        catalog={props.library.catalog}
        isLoading={props.library.isLoading}
        error={props.library.error}
        onRetry={props.library.onRetry}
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
  const isCentredState = !isLibrary && !isSearching && isCloudShown && isCloudBlocked && cloud.status !== "loading";
  const body = isLibrary ? libraryBody : isSearching ? searchBody : isCloudShown ? cloudBody : localBody;

  const controls = isLibrary ? (
    <SearchInput value={props.libraryQuery} onChangeText={props.onLibraryQueryChange} placeholder="Search the Ollama library" testID="model-library-search" />
  ) : (
    <PickerControls
      hasTabs={isOnDeviceEnabled && !isSearching}
      tab={tab}
      onTabChange={props.onTabChange}
      localCount={localCount}
      cloudCount={hasNoCount ? null : cloud.list.all.length}
      query={query}
      onQueryChange={props.onQueryChange}
      isSearchDisabled={isCloudShown && isCloudBlocked && !isSearching}
      shouldFocusSearch={props.shouldFocusSearch === true}
      hasFilters={(tab === "cloud" || isSearching || !isOnDeviceEnabled) && !isCloudBlocked}
      filters={cloud.filters}
      counts={filterCounts(cloud.list.all)}
      onToggleFilter={cloud.onToggleFilter}
    />
  );

  return (
    <Sheet
      isOpen={props.isOpen}
      onClose={props.onClose}
      kind="picker"
      hasBottomInset={false}
      isScrimBlurred={false}
      overlays={
        <>
          <ChipMenu menu={props.menuOverride ?? chipMenu.menu} onDismiss={chipMenu.close} originRef={chipMenu.originRef} />
          <PickerDialogs dialog={dialog} onConfirm={props.onDialogConfirm} onDismiss={props.onDialogDismiss} />
        </>
      }
    >
      {/* The list fades into the sheet at its edges, in place of a hard cut. */}
      <SheetPage
        gap={m.listGap}
        header={
          <>
            <PickerHeader
              title={title}
              isLibrary={isLibrary}
              isDefaultMode={isDefaultMode}
              onBack={(): void => props.onPageChange("list")}
              onClose={props.onClose}
            />
            {isLarge ? null : controls}
          </>
        }
        contentStyle={{ paddingBottom: MP.listPadBottom, gap: m.listGap }}
        contentClassName="grow"
        isBottomInsetPadded={isCentredState}
        fadeColor={colors.surfaceRaised}
        {...(props.startsScrolled !== undefined ? { startsScrolled: props.startsScrolled } : {})}
        testID="model-scroll"
      >
        {isLarge ? controls : null}
        {body}
      </SheetPage>
    </Sheet>
  );
}
