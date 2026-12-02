// Bottom sheet for picking the active cloud model — radio + name + capability chips, auto-dismisses on tap.

import * as Haptics from "expo-haptics";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import X from "lucide-react-native/icons/x";
import type { CloudModel } from "@/modules/models/api/models";
import { IconButton } from "@/components/ui/IconButton";
import {
  ActiveModelCard,
  CAPABILITY_CHOICES,
  FilterChip,
  ModelGroup,
  ModelRow,
  type CapabilityFilter,
} from "@/components/models/ModelRows";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import {
  OnDeviceDownloadConfirm,
  OnDeviceDownloadSection,
} from "@/components/models/OnDeviceDownloadSection";
import { NoModelMatches } from "@/components/models/NoModelMatches";
import { SearchInput } from "@/components/ui/SearchInput";
import { Sheet } from "@/components/ui/Sheet";
import { SheetHeader } from "@/components/ui/SheetHeader";
import { componentLayout } from "@/lib/design/tokens";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import { formatBytes } from "@/modules/chat/lib/formatBytes";
import { useAvailableModels } from "@/modules/models/hooks/useAvailableModels";
import { useDeleteOnDeviceModel } from "@/modules/models/hooks/useDeleteOnDeviceModel";
import {
  isOnDeviceSupported,
  type OnDeviceModelInfo,
} from "@/lib/onDevice/onDeviceLLM";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useListModelCapabilities } from "@/modules/models/hooks/useModelCapabilities";
import { useChatModel } from "@/modules/models/hooks/useChatModel";
import { useSelectedModel } from "@/modules/models/hooks/useSelectedModel";
import { useUIStore } from "@/lib/stores/ui.store";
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

// Search leads, because the cloud catalogue is long enough to scroll; the two capability toggles are the shortcut.
export function ModelPickerSheet({
  visible,
  onClose,
  chatId,
}: ModelPickerSheetProps): React.ReactElement {
  const modelsQuery = useAvailableModels();
  const isOnDeviceEnabled = visible && isOnDeviceSupported();
  // App Review 4.2.3: a model is several hundred MB, so its size is stated and the download confirmed before it starts.
  const [pendingDownload, setPendingDownload] =
    useState<OnDeviceModelInfo | null>(null);
  const { remove } = useDeleteOnDeviceModel();
  const [pendingRemoval, setPendingRemoval] = useState<CloudModel | null>(null);
  const mode = useUIStore((s) => s.modelPickerMode);
  // "default" → writes the persisted user preference; "current" → pins the model to this chat (chats.model).
  const defaultModel = useSelectedModel();
  const chat = useChatModel(chatId);
  const activeModel = mode === "default" ? defaultModel.model : chat.model;
  const writeModel = mode === "default" ? defaultModel.setModel : chat.setForCurrentChat;
  const title = mode === "default" ? "Default model" : "Choose a model";
  // Tracks which model is being confirmed (showing the check) before close.
  const [confirmingName, setConfirmingName] = useState<string | null>(null);
  // Independent toggles rather than one selection: asking for a model that both sees and reasons is a real request.
  const [activeFilters, setActiveFilters] = useState<
    readonly CapabilityFilter[]
  >([]);
  const [query, setQuery] = useState("");
  // Reset transient picker state on every open so the user always lands on the full, unfiltered list.
  useEffect(() => {
    if (visible) {
      setConfirmingName(null);
      setActiveFilters([]);
      setQuery("");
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
  const handleSelect = useCallback(
    (m: CloudModel): void => {
      writeModel(m);
      setConfirmingName(m.name);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
        (err: unknown) => {
          console.warn("ModelPickerSheet: haptic failed", err);
        },
      );
      setTimeout(() => onClose(), SHEET_CLOSE_DELAY_MS);
    },
    [writeModel, onClose],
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
  // Opens on the tab the current model lives on, so "in use" is always in view.
  const [tab, setTab] = useState<"local" | "cloud">("cloud");
  useEffect(() => {
    if (!visible) return;
    const requested = useUIStore.getState().modelPickerTab;
    setTab((requested === "local" && !isOnDeviceEnabled ? null : requested) ?? (activeModel?.isOnDevice === true && isOnDeviceEnabled ? "local" : "cloud"));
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
  const visibleModels = useMemo(() => {
    // Matched against the displayed name so typing "kimi" finds it whether or not the wire name carries a cloud tag.
    const needle = query.trim().toLowerCase();
    return (tab === "cloud" ? cloudModels : localModels).filter((m) => {
      if (needle && !formatModelName(m.name).toLowerCase().includes(needle)) {
        return false;
      }
      const caps = capabilitiesByName.get(m.name) ?? [];
      // The filter chips live on the Cloud tab only, so they must not hide anything on Local.
      return tab === "local" || activeFilters.every((key) => caps.includes(key));
    });
  }, [tab, cloudModels, localModels, capabilitiesByName, activeFilters, query]);
  // The model in use is shown as its own card, so it leaves the lists below.
  const inUse = tab === "cloud" ? visibleModels.find((m) => m.name === activeModel?.name) : undefined;
  const listed = visibleModels.filter((m) => m !== inUse);
  const suggested = tab === "cloud" ? listed.filter((m) => m.isRecommended === true) : [];
  const others = tab === "cloud" ? listed.filter((m) => m.isRecommended !== true) : listed;
  const renderRow = (m: CloudModel, isLast: boolean): React.ReactElement => (
    <ModelRow
      key={m.name}
      model={m}
      capabilities={capabilitiesByName.get(m.name) ?? []}
      isSelected={activeModel?.name === m.name || confirmingName === m.name}
      isLast={isLast}
      onPress={(): void => handleSelect(m)}
      onRemove={m.isOnDevice === true ? (): void => setPendingRemoval(m) : undefined}
    />
  );
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      snapPoints={[MODEL_PICKER_SHEET_SNAP]}
      regularPresentation="modal"
      overlays={
        <>
          <ConfirmDialog
            visible={pendingRemoval !== null}
            title={`Remove ${pendingRemoval ? formatModelName(pendingRemoval.name) : ""}?`}
            message={
              pendingRemoval
                ? `Frees ${formatBytes(pendingRemoval.bytes ?? 0)} on this device. You can download it again at any time.`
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
          <IconButton
            icon={X}
            onPress={onClose}
            accessibilityLabel="Close"
            tone="muted"
          />
        }
      />
      {isOnDeviceEnabled ? (
        <View style={{ paddingHorizontal: componentLayout.listSection.insetX, paddingBottom: 12 }}>
          <SegmentedControl
            options={[
              { label: `Local  ${localModels.length}`, value: "local" },
              { label: `Cloud  ${cloudModels.length}`, value: "cloud" },
            ]}
            value={tab}
            onChange={(v): void => setTab(v === "local" ? "local" : "cloud")}
            testID="model-tabs"
          />
        </View>
      ) : null}
      <View style={{ paddingHorizontal: componentLayout.listSection.insetX, paddingBottom: 12 }}>
        <SearchInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search models"
          testID="model-search"
        />
      </View>
      {tab === "cloud" ? (
        <View style={{ paddingBottom: 12 }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: componentLayout.listSection.insetX, gap: 8 }}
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
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: componentLayout.listSection.insetX,
          paddingBottom: LIST_PAD_BOTTOM,
          gap: 16,
        }}
        showsVerticalScrollIndicator={false}
        bounces
      >
        {tab === "cloud" && modelsQuery.isLoading ? (
          <Text className="font-sans text-footnote text-muted-foreground py-8 text-center">
            Loading models…
          </Text>
        ) : tab === "cloud" && modelsQuery.isError ? (
          <Text className="font-sans text-footnote text-muted-foreground py-8 text-center">
            Could not load models
          </Text>
        ) : tab === "cloud" && cloudModels.length === 0 ? (
          <Text className="font-sans text-footnote text-muted-foreground py-8 text-center">
            No cloud models available
          </Text>
        ) : visibleModels.length === 0 && (tab === "cloud" || localModels.length > 0) ? (
          <NoModelMatches
            query={query}
            activeLabels={activeLabels}
            onReset={handleReset}
          />
        ) : (
          <>
            {tab === "cloud" && inUse ? (
              <ActiveModelCard model={inUse} capabilities={capabilitiesByName.get(inUse.name) ?? []} />
            ) : null}
            {suggested.length > 0 ? (
              <ModelGroup title="Suggested by Ollama">
                {suggested.map((m, index) => renderRow(m, index === suggested.length - 1))}
              </ModelGroup>
            ) : null}
            {others.length > 0 ? (
              <ModelGroup title={tab === "cloud" ? (suggested.length > 0 ? "All models" : undefined) : "On this device"}>
                {others.map((m, index) => renderRow(m, index === others.length - 1))}
              </ModelGroup>
            ) : null}
          </>
        )}
        {tab === "local" ? (
          <OnDeviceDownloadSection
            isEnabled={isOnDeviceEnabled}
            models={models}
            query={query}
            activeFilters={[]}
            onRequestDownload={setPendingDownload}
          />
        ) : null}
      </ScrollView>
    </Sheet>
  );
}
