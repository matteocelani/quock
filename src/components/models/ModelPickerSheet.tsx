// Bottom sheet for picking the active model: Local (on this phone) and Cloud tabs, search, capability filters, and
// the "Get More Models" download list. Auto-dismisses on a pick.

import * as Haptics from "expo-haptics";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import CloudAlert from "lucide-react-native/icons/cloud-alert";
import CloudIcon from "lucide-react-native/icons/cloud";
import CloudOff from "lucide-react-native/icons/cloud-off";
import X from "lucide-react-native/icons/x";
import type { CloudModel } from "@/modules/models/api/models";
import { IconButton } from "@/components/ui/IconButton";
import {
  ActiveModelCard,
  CAPABILITY_CHOICES,
  FilterChip,
  ModelGroup,
  ModelRow,
  useIsLargeText,
  type CapabilityFilter,
} from "@/components/models/ModelRows";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import {
  OnDeviceDownloadConfirm,
  OnDeviceLibrary,
} from "@/components/models/OnDeviceDownloadSection";
import { LocalModels } from "@/components/models/LocalModels";
import {
  LibraryLinkCard,
  ModelSkeleton,
  PickerState,
  type PickerStateAction,
} from "@/components/models/PickerStates";
import { NoModelMatches } from "@/components/models/NoModelMatches";
import { Pressable } from "@/components/ui/Pressable";
import { SearchInput } from "@/components/ui/SearchInput";
import { Sheet } from "@/components/ui/Sheet";
import { SheetHeader } from "@/components/ui/SheetHeader";
import { componentLayout, timingsNamed } from "@/lib/design/tokens";
import { NetworkError } from "@/lib/api/errors";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import {
  DEVICE_NOUN,
  formatFilterSummary,
  formatModelBytes,
  splitModelName,
} from "@/modules/models/lib/localModels";
import { useAvailableModels } from "@/modules/models/hooks/useAvailableModels";
import { useCloudModels } from "@/modules/models/hooks/useCloudModels";
import { useCreateOnDeviceModel } from "@/modules/models/hooks/useCreateOnDeviceModel";
import { useDeleteOnDeviceModel } from "@/modules/models/hooks/useDeleteOnDeviceModel";
import { useFreeDiskSpace } from "@/modules/models/hooks/useFreeDiskSpace";
import {
  isOnDeviceSupported,
  type OnDeviceModelInfo,
} from "@/lib/onDevice/onDeviceLLM";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useListModelCapabilities } from "@/modules/models/hooks/useModelCapabilities";
import { useChatModel } from "@/modules/models/hooks/useChatModel";
import { useSelectedModel } from "@/modules/models/hooks/useSelectedModel";
import { useOnDeviceDownloadsStore } from "@/modules/models/stores/onDeviceDownloads.store";
import { useOnDevicePreparingStore } from "@/modules/models/stores/onDevicePreparing.store";
import { useUIStore } from "@/lib/stores/ui.store";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { useStartSignIn } from "@/modules/auth/hooks/useStartSignIn";
import type { ChatId } from "@/lib/types/ids";
import {
  MODEL_PICKER_SHEET_SNAP,
  SHEET_CLOSE_DELAY_MS,
} from "@/modules/models/constants";

export interface ModelPickerSheetProps {
  visible: boolean;
  onClose: () => void;
  // The open chat, pinned to in "current" mode. Null while one is being created: the picker lives in the header, which
  // outlives the screen, and with no chat to pin to a pick can only move the global default.
  chatId: ChatId | null;
}
// Bottom padding inside the model list — leaves room below the last row so it never sits flush against the sheet's bottom edge.
const LIST_PAD_BOTTOM = 24;
const INSET_X = componentLayout.listSection.insetX;

type PickerView = "list" | "library";

function removeTitle(model: CloudModel | null): string {
  if (!model) return "Remove?";
  const { family, tag } = splitModelName(model.name);
  return `Remove ${tag ? `${family}:${tag}` : family}?`;
}

// Search leads, because the cloud catalogue is long enough to scroll; the two capability toggles are the shortcut.
export function ModelPickerSheet({
  visible,
  onClose,
  chatId,
}: ModelPickerSheetProps): React.ReactElement {
  const modelsQuery = useAvailableModels();
  const cloudQuery = useCloudModels();
  const { isAuthenticated } = useAuth();
  const startSignIn = useStartSignIn();
  const isOnDeviceEnabled = visible && isOnDeviceSupported();
  const isLargeText = useIsLargeText();
  // App Review 4.2.3: a model is several hundred MB, so its size is stated and the download confirmed before it starts.
  const [pendingDownload, setPendingDownload] =
    useState<OnDeviceModelInfo | null>(null);
  const { remove } = useDeleteOnDeviceModel();
  const { pull } = useCreateOnDeviceModel();
  const [pendingRemoval, setPendingRemoval] = useState<CloudModel | null>(null);
  const downloads = useOnDeviceDownloadsStore((s) => s.downloads);
  const preparingName = useOnDevicePreparingStore((s) => s.model);
  const mode = useUIStore((s) => s.modelPickerMode);
  // "default" → writes the persisted user preference; "current" → pins the model to this chat (chats.model).
  const defaultModel = useSelectedModel();
  const chat = useChatModel(chatId);
  const isDefaultMode = mode === "default";
  const activeModel = isDefaultMode ? defaultModel.model : chat.model;
  const writeModel = isDefaultMode ? defaultModel.setModel : chat.setForCurrentChat;
  const removedName = isDefaultMode ? null : chat.removedName;
  const [view, setView] = useState<PickerView>("list");
  const isLibrary = view === "library";
  const title = isLibrary ? "Get More Models" : isDefaultMode ? "Default Model" : "Choose a model";
  // Tracks which model is being confirmed (showing the check) before close.
  const [confirmingName, setConfirmingName] = useState<string | null>(null);
  // Independent toggles rather than one selection: asking for a model that both sees and reasons is a real request.
  const [activeFilters, setActiveFilters] = useState<
    readonly CapabilityFilter[]
  >([]);
  const [query, setQuery] = useState("");
  const [libraryQuery, setLibraryQuery] = useState("");
  // Reset transient picker state on every open so the user always lands on the full, unfiltered list.
  useEffect(() => {
    if (visible) {
      setConfirmingName(null);
      setActiveFilters([]);
      setQuery("");
      setLibraryQuery("");
      setView("list");
      setPendingDownload(null);
      setPendingRemoval(null);
    }
  }, [visible]);
  const handleFilterTap = useCallback((key: CapabilityFilter): void => {
    setActiveFilters((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  }, []);
  const clearPendingDownload = useCallback((): void => {
    setPendingDownload(null);
  }, []);
  const handleReset = useCallback((): void => {
    setActiveFilters([]);
    setQuery("");
  }, []);
  const confirmPick = useCallback(
    (m: CloudModel, write: (model: CloudModel) => void): void => {
      write(m);
      setConfirmingName(m.name);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
        (err: unknown) => {
          console.warn("ModelPickerSheet: haptic failed", err);
        },
      );
      setTimeout(() => onClose(), SHEET_CLOSE_DELAY_MS);
    },
    [onClose],
  );
  const handleSelect = useCallback(
    (m: CloudModel): void => confirmPick(m, writeModel),
    [confirmPick, writeModel],
  );
  const handleSetDefault = useCallback(
    (m: CloudModel): void => confirmPick(m, defaultModel.setModel),
    [confirmPick, defaultModel.setModel],
  );
  const models = useMemo(() => modelsQuery.data ?? [], [modelsQuery.data]);
  // Asked for only while open: this sheet is mounted for the whole session (visibility is a prop, and `Modal` renders
  // nothing while hidden), so an unconditional list would fire one `/api/show` per model at launch for nobody.
  const names = useMemo(
    () => (visible ? models.map((m) => m.name) : []),
    [models, visible],
  );
  const capabilitiesByName = useListModelCapabilities(names);
  const activeLabels = useMemo(
    () =>
      CAPABILITY_CHOICES.filter((c) => activeFilters.includes(c.key)).map(
        (c) => c.label,
      ),
    [activeFilters],
  );
  const cloudModels = useMemo(() => models.filter((m) => m.isOnDevice !== true), [models]);
  const localModels = useMemo(() => models.filter((m) => m.isOnDevice === true), [models]);
  const installedNames = useMemo(() => new Set(localModels.map((m) => m.name)), [localModels]);
  const freeBytes = useFreeDiskSpace(isOnDeviceEnabled, `${localModels.length}:${downloads.size}`);
  // Opens on the tab the current model lives on, so "in use" is always in view.
  const [tab, setTab] = useState<"local" | "cloud">("cloud");
  useEffect(() => {
    if (!visible) return;
    const requested = useUIStore.getState().modelPickerTab;
    const isLocalChoice = activeModel?.isOnDevice === true || removedName !== null;
    setTab((requested === "local" && !isOnDeviceEnabled ? null : requested) ?? (isLocalChoice && isOnDeviceEnabled ? "local" : "cloud"));
    // Only on open: a pick must not flip the tab under the user.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  const countByCapability = useMemo<Record<CapabilityFilter, number>>(
    () => ({
      vision: cloudModels.filter((m) => capabilitiesByName.get(m.name)?.includes("vision")).length,
      thinking: cloudModels.filter((m) => capabilitiesByName.get(m.name)?.includes("thinking")).length,
    }),
    [cloudModels, capabilitiesByName],
  );
  const needle = query.trim().toLowerCase();
  // A query steps the tabs aside: it searches this phone and the cloud together.
  const isSearching = needle !== "" && isOnDeviceEnabled;
  const matchesCapabilities = useCallback(
    (m: CloudModel): boolean => {
      const caps = capabilitiesByName.get(m.name) ?? [];
      return activeFilters.every((key) => caps.includes(key));
    },
    [capabilitiesByName, activeFilters],
  );
  // Matched against the displayed name so typing "kimi" finds it whether or not the wire name carries a cloud tag.
  const matchesQuery = useCallback(
    (m: CloudModel): boolean => !needle || formatModelName(m.name).toLowerCase().includes(needle),
    [needle],
  );
  const visibleCloud = useMemo(
    () => cloudModels.filter((m) => matchesQuery(m) && matchesCapabilities(m)),
    [cloudModels, matchesQuery, matchesCapabilities],
  );
  const visibleLocal = useMemo(
    () => localModels.filter(matchesQuery),
    [localModels, matchesQuery],
  );
  const hasFilters = activeFilters.length > 0;
  // The model in use is shown as its own card, so it leaves the lists below; with a filter or a query it steps aside.
  const inUse =
    !hasFilters && needle === "" ? visibleCloud.find((m) => m.name === activeModel?.name) : undefined;
  const listed = visibleCloud.filter((m) => m !== inUse);
  const suggested = listed.filter((m) => m.isRecommended === true);
  const others = listed.filter((m) => m.isRecommended !== true);
  const renderRow = (m: CloudModel, isLast: boolean): React.ReactElement => (
    <ModelRow
      key={m.name}
      model={m}
      capabilities={capabilitiesByName.get(m.name) ?? []}
      isSelected={activeModel?.name === m.name || confirmingName === m.name}
      isLast={isLast}
      isLargeText={isLargeText}
      onPress={(): void => handleSelect(m)}
    />
  );
  const openLibrary = useCallback((): void => {
    setLibraryQuery(query);
    setView("library");
  }, [query]);
  const goToLocal = useCallback((): void => setTab("local"), []);
  const retryCloud = useCallback((): void => {
    void cloudQuery.refetch();
  }, [cloudQuery]);

  const cloudCount = cloudQuery.isLoading || (cloudQuery.isError && cloudModels.length === 0) ? "" : `  ${cloudModels.length}`;
  const controls = (
    <>
      {isOnDeviceEnabled && !isSearching ? (
        <View style={{ paddingHorizontal: INSET_X, paddingBottom: 12 }}>
          <SegmentedControl
            options={[
              { label: `Local  ${localModels.length}`, value: "local" },
              { label: `Cloud${cloudCount}`, value: "cloud" },
            ]}
            value={tab}
            onChange={(v): void => setTab(v === "local" ? "local" : "cloud")}
            testID="model-tabs"
          />
        </View>
      ) : null}
      <View style={{ paddingHorizontal: INSET_X, paddingBottom: 12 }}>
        <SearchInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search models"
          testID="model-search"
        />
      </View>
      {tab === "cloud" || isSearching ? (
        <View style={{ paddingBottom: 12 }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: INSET_X, gap: 8 }}
          >
            {CAPABILITY_CHOICES.map((choice) => (
              <FilterChip
                key={choice.key}
                choice={choice}
                count={countByCapability[choice.key]}
                isOn={activeFilters.includes(choice.key)}
                onPress={(): void => handleFilterTap(choice.key)}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}
    </>
  );

  const unavailableActions = (isOffline: boolean): PickerStateAction[] => {
    const local: PickerStateAction[] = isOnDeviceEnabled
      ? [{ label: `Use a Model on This ${DEVICE_NOUN}`, onPress: goToLocal, testID: "model-use-local" }]
      : [];
    const retry: PickerStateAction = { label: "Try Again", onPress: retryCloud, testID: "model-retry" };
    return isOffline ? [...local, retry] : [retry, ...local];
  };
  const stillWorks = isOnDeviceEnabled ? `\nModels on this ${DEVICE_NOUN} still work.` : "";

  const cloudBody = ((): React.ReactElement => {
    // On-device only: the cloud catalogue needs an account, and Sign In runs Consent again.
    if (!isAuthenticated) {
      return (
        <PickerState
          icon={CloudIcon}
          title="Sign in to use cloud models"
          message={`Models on this ${DEVICE_NOUN} work without an account.`}
          actions={[
            {
              label: "Sign In",
              isPrimary: true,
              onPress: (): void => {
                onClose();
                setTimeout(startSignIn, timingsNamed.sheetCloseTail);
              },
              testID: "model-sign-in",
            },
          ]}
          testID="model-signed-out"
        />
      );
    }
    if (cloudQuery.isLoading) return <ModelSkeleton />;
    if (cloudQuery.isError && cloudModels.length === 0) {
      if (cloudQuery.error instanceof NetworkError) {
        return (
          <PickerState
            icon={CloudOff}
            title="You’re offline"
            message={`Cloud models need a connection.${stillWorks}`}
            actions={unavailableActions(true)}
            testID="model-offline"
          />
        );
      }
      return (
        <PickerState
          icon={CloudAlert}
          title="Couldn’t load models"
          message={`Ollama couldn’t be reached this time.${stillWorks}`}
          actions={unavailableActions(false)}
          testID="model-error"
        />
      );
    }
    if (cloudModels.length === 0) {
      return (
        <PickerState
          icon={CloudIcon}
          title="No cloud models available"
          message={`Ollama has no cloud models for this account right now.${stillWorks}`}
          actions={isOnDeviceEnabled ? [unavailableActions(true)[0] as PickerStateAction] : []}
          testID="model-empty"
        />
      );
    }
    if (visibleCloud.length === 0) {
      return <NoModelMatches query={query} activeLabels={activeLabels} onReset={handleReset} />;
    }
    return (
      <>
        {hasFilters ? (
          <View className="flex-row items-center" style={{ gap: 6, paddingHorizontal: 4 }}>
            <Text className="font-sans text-footnote text-label-secondary" testID="model-filter-summary">
              {formatFilterSummary(visibleCloud.length, cloudModels.length)} ·
            </Text>
            <Pressable onPress={(): void => setActiveFilters([])} accessibilityLabel="Clear filters" testID="model-filter-clear">
              <Text className="font-sans font-medium text-footnote text-primary">Clear</Text>
            </Pressable>
          </View>
        ) : null}
        {inUse ? (
          <ActiveModelCard
            model={inUse}
            capabilities={capabilitiesByName.get(inUse.name) ?? []}
            label={isDefaultMode ? "Default" : "In use"}
          />
        ) : null}
        {suggested.length > 0 ? (
          <ModelGroup title="Suggested by Ollama">
            {suggested.map((m, index) => renderRow(m, index === suggested.length - 1))}
          </ModelGroup>
        ) : null}
        {others.length > 0 ? (
          <ModelGroup title={suggested.length > 0 ? "All models" : undefined}>
            {others.map((m, index) => renderRow(m, index === others.length - 1))}
          </ModelGroup>
        ) : null}
        {!hasFilters && needle === "" ? (
          <Text className="font-sans text-footnote text-label-secondary text-center" testID="model-count-footer">
            {cloudModels.length} models on Ollama Cloud
          </Text>
        ) : null}
      </>
    );
  })();

  const searchBody = ((): React.ReactElement => {
    const libraryLink = (
      <LibraryLinkCard
        title="Search the Ollama library"
        subtitle={`Find “${query.trim()}” models to download`}
        onPress={openLibrary}
        testID="model-search-library"
      />
    );
    if (visibleLocal.length === 0 && visibleCloud.length === 0) {
      return (
        <>
          <NoModelMatches query={query} activeLabels={activeLabels} isEverywhere onReset={handleReset} />
          {libraryLink}
        </>
      );
    }
    const localRows = visibleLocal.map((m, index) => (
      <ModelRow
        key={m.name}
        model={{ ...m, description: m.bytes ? formatModelBytes(m.bytes) : undefined }}
        capabilities={[]}
        isSelected={activeModel?.name === m.name || confirmingName === m.name}
        isLast={index === visibleLocal.length - 1}
        isLargeText={isLargeText}
        onPress={(): void => handleSelect(m)}
      />
    ));
    return (
      <>
        {visibleLocal.length > 0 ? <ModelGroup title={`On this ${DEVICE_NOUN}`}>{localRows}</ModelGroup> : null}
        {visibleCloud.length > 0 ? (
          <ModelGroup title="Ollama Cloud">
            {visibleCloud.map((m, index) => renderRow(m, index === visibleCloud.length - 1))}
          </ModelGroup>
        ) : null}
        {libraryLink}
      </>
    );
  })();

  const body = isLibrary ? (
    <OnDeviceLibrary
      isEnabled={isOnDeviceEnabled}
      installedNames={installedNames}
      downloads={downloads}
      query={libraryQuery}
      onRequestDownload={setPendingDownload}
      onResume={pull}
    />
  ) : isSearching ? (
    searchBody
  ) : tab === "local" && isOnDeviceEnabled ? (
    <LocalModels
      installed={localModels}
      downloads={downloads}
      activeName={activeModel?.name ?? confirmingName ?? undefined}
      preparingName={preparingName}
      removedName={removedName}
      freeBytes={freeBytes}
      query=""
      isDefaultMode={isDefaultMode}
      onUse={handleSelect}
      onSetDefault={handleSetDefault}
      onRemove={setPendingRemoval}
      onResume={pull}
      onOpenLibrary={openLibrary}
    />
  ) : (
    cloudBody
  );

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      snapPoints={[MODEL_PICKER_SHEET_SNAP]}
      overlays={
        <>
          <ConfirmDialog
            visible={pendingRemoval !== null}
            title={removeTitle(pendingRemoval)}
            message={
              pendingRemoval
                ? `Frees ${formatModelBytes(pendingRemoval.bytes ?? 0)} on this ${DEVICE_NOUN}. You can download it again at any time.`
                : undefined
            }
            confirmLabel="Remove"
            destructive
            onConfirm={(): void => {
              if (pendingRemoval) remove(pendingRemoval.name);
              setPendingRemoval(null);
            }}
            onCancel={(): void => setPendingRemoval(null)}
            testID="model-remove-confirm"
          />
          <OnDeviceDownloadConfirm
            pending={pendingDownload}
            onDone={clearPendingDownload}
          />
        </>
      }
    >
      <SheetHeader
        title={title}
        left={
          isLibrary ? (
            <IconButton
              icon={ChevronLeft}
              onPress={(): void => setView("list")}
              accessibilityLabel="Back"
              tone="muted"
              testID="model-library-back"
            />
          ) : (
            <IconButton
              icon={X}
              onPress={onClose}
              accessibilityLabel="Close"
              tone="muted"
            />
          )
        }
      />
      {isDefaultMode && !isLibrary ? (
        <Text className="font-sans text-footnote text-label-secondary text-center" style={{ paddingHorizontal: INSET_X, paddingBottom: 12 }}>
          Used for new chats. Open chats keep their model.
        </Text>
      ) : null}
      {isLibrary ? (
        <View style={{ paddingHorizontal: INSET_X, paddingBottom: 12 }}>
          <SearchInput
            value={libraryQuery}
            onChangeText={setLibraryQuery}
            placeholder="Search the Ollama library"
            testID="model-library-search"
          />
        </View>
      ) : isLargeText ? null : (
        controls
      )}
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: INSET_X,
          paddingBottom: LIST_PAD_BOTTOM,
          gap: 16,
        }}
        showsVerticalScrollIndicator={false}
        bounces
      >
        {isLargeText && !isLibrary ? (
          // At accessibility sizes only the × and the title stay pinned; the rest scrolls with the list.
          <View style={{ marginHorizontal: -INSET_X }}>{controls}</View>
        ) : null}
        {body}
      </ScrollView>
    </Sheet>
  );
}
