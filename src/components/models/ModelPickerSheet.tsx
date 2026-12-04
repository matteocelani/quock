// The model sheet's container: wires the picker to the cloud list, the models on this phone, the downloads and the
// chat's model, then hands plain data to `ModelPickerView`. Auto-dismisses on a pick.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ModelPickerView,
  type CloudStatus,
  type PickerPage,
  type PickerTab,
} from "@/components/models/ModelPickerView";
import { NetworkError } from "@/lib/api/errors";
import { useHaptics } from "@/lib/hooks/useHaptics";
import { modelReadyToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import { useUIStore } from "@/lib/stores/ui.store";
import { timingsNamed } from "@/lib/design/tokens";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { useStartSignIn } from "@/modules/auth/hooks/useStartSignIn";
import type { ChatId } from "@/lib/types/ids";
import { canPauseOnDevicePull, isOnDeviceSupported, type OnDeviceModelInfo } from "@/lib/onDevice/onDeviceLLM";
import { useAppleIntelligence } from "@/modules/models/hooks/useAppleIntelligence";
import { useAvailableModels } from "@/modules/models/hooks/useAvailableModels";
import { useChatModel } from "@/modules/models/hooks/useChatModel";
import { useCloudModels } from "@/modules/models/hooks/useCloudModels";
import { type OnDeviceModelReady, useCreateOnDeviceModel } from "@/modules/models/hooks/useCreateOnDeviceModel";
import { usePinModelToActiveChat } from "@/modules/chat/hooks/usePinModelToActiveChat";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import { formatModelBytes } from "@/modules/models/lib/localModels";
import { useDeleteOnDeviceModel } from "@/modules/models/hooks/useDeleteOnDeviceModel";
import { useFreeDiskSpace } from "@/modules/models/hooks/useFreeDiskSpace";
import { useModelDetailsForPicker } from "@/modules/models/hooks/useModelDetailsForPicker";
import { useListOnDeviceCatalog } from "@/modules/models/hooks/useOnDeviceModels";
import { useSelectedModel } from "@/modules/models/hooks/useSelectedModel";
import { SHEET_CLOSE_DELAY_MS } from "@/modules/models/constants";
import { buildCloudList, type CloudFilter } from "@/modules/models/lib/cloudList";
import { IS_COMPACTED } from "@/components/models/OnDeviceDownloadSection";
import { useOnDeviceDownloadsStore } from "@/modules/models/stores/onDeviceDownloads.store";
import type { PickerDialog } from "@/components/models/PickerDialogs";
import { useOnDevicePreparingStore } from "@/modules/models/stores/onDevicePreparing.store";
import { useRetryWhenSpaceFrees } from "@/modules/models/hooks/useRetryWhenSpaceFrees";
import { isDamaged } from "@/modules/models/lib/downloadStatus";
import type { CloudModel } from "@/modules/models/api/models";

export interface ModelPickerSheetProps {
  visible: boolean;
  onClose: () => void;
  // The open chat, pinned to in "current" mode. Null while one is being created: the picker lives in the header, which
  // outlives the screen, and with no chat to pin to a pick can only move the global default.
  chatId: ChatId | null;
}

export function ModelPickerSheet({ visible, onClose, chatId }: ModelPickerSheetProps): React.ReactElement {
  const modelsQuery = useAvailableModels();
  const cloudQuery = useCloudModels();
  const { isAuthenticated } = useAuth();
  const startSignIn = useStartSignIn();
  const isOnDeviceEnabled = visible && isOnDeviceSupported();
  const appleState = useAppleIntelligence();
  const toast = useToast();
  const pinToActiveChat = usePinModelToActiveChat();
  const announceReady = useCallback(
    ({ model, totalBytes }: OnDeviceModelReady): void => {
      // The picker's row already says it while the picker is open; finished elsewhere, a toast says it and offers Use.
      if (useUIStore.getState().modelPickerOpen) return;
      toast(modelReadyToast(formatModelName(model), formatModelBytes(totalBytes), (): void => pinToActiveChat(model)));
    },
    [pinToActiveChat, toast],
  );
  const { pull, pause, cancel, redownload } = useCreateOnDeviceModel(announceReady);
  const { remove } = useDeleteOnDeviceModel();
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

  const [page, setPage] = useState<PickerPage>("list");
  const [tab, setTab] = useState<PickerTab>("cloud");
  const [query, setQuery] = useState("");
  const [libraryQuery, setLibraryQuery] = useState("");
  const [isFitsOnly, setIsFitsOnly] = useState(true);
  // Independent toggles rather than one selection: asking for a model that sees and is cheap is a real request.
  const [filters, setFilters] = useState<readonly CloudFilter[]>([]);
  // Tracks which model is being confirmed (showing the check) before close.
  const [confirmingName, setConfirmingName] = useState<string | null>(null);
  const [dialog, setDialog] = useState<PickerDialog | null>(null);

  // Reset transient picker state on every open so the user always lands on the full, unfiltered list.
  useEffect(() => {
    if (visible) {
      setConfirmingName(null);
      setFilters([]);
      setQuery("");
      setLibraryQuery("");
      setIsFitsOnly(true);
      setPage("list");
      setDialog(null);
    }
  }, [visible]);

  const models = useMemo(() => modelsQuery.data ?? [], [modelsQuery.data]);
  const cloudModels = useMemo(() => models.filter((m) => m.isOnDevice !== true), [models]);
  const localModels = useMemo(() => models.filter((m) => m.isOnDevice === true), [models]);
  // Asked for only while open: this sheet is mounted for the whole session (visibility is a prop, and `Modal` renders
  // nothing while hidden), so an unconditional list would fire one `/api/show` per model at launch for nobody.
  const details = useModelDetailsForPicker(cloudModels, visible);
  const list = useMemo(
    () => buildCloudList({ models: cloudModels, details, filters, query }),
    [cloudModels, details, filters, query],
  );
  const catalogQuery = useListOnDeviceCatalog(isOnDeviceEnabled && page === "library");
  const freeBytes = useFreeDiskSpace(isOnDeviceEnabled, `${localModels.length}:${downloads.size}`);
  // Damaged files are deleted before the model comes down again (82); anything else carries on from what it has.
  const resume = useCallback(
    (model: string): void => {
      const download = downloads.get(model);
      if (download !== undefined && isDamaged(download)) redownload(model);
      else pull(model);
    },
    [downloads, pull, redownload],
  );
  const retryable = useRetryWhenSpaceFrees(isOnDeviceEnabled, downloads, pull);

  // Opens on the tab the current model lives on, so "in use" is always in view.
  useEffect(() => {
    if (!visible) return;
    const requested = useUIStore.getState().modelPickerTab;
    const isLocalChoice = activeModel?.isOnDevice === true || removedName !== null;
    setTab((requested === "local" && !isOnDeviceEnabled ? null : requested) ?? (isLocalChoice && isOnDeviceEnabled ? "local" : "cloud"));
    // Only on open: a pick must not flip the tab under the user.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const haptics = useHaptics();
  // A model picked plays Selection, and only through useHaptics, so Settings › Haptics silences it.
  const confirmPick = useCallback(
    (m: CloudModel, write: (model: CloudModel) => void): void => {
      write(m);
      setConfirmingName(m.name);
      haptics.selection();
      setTimeout(() => onClose(), SHEET_CLOSE_DELAY_MS);
    },
    [haptics, onClose],
  );
  const handlePick = useCallback((m: CloudModel): void => confirmPick(m, writeModel), [confirmPick, writeModel]);
  const handleSetDefault = useCallback(
    (m: CloudModel): void => confirmPick(m, defaultModel.setModel),
    [confirmPick, defaultModel.setModel],
  );
  const toggleFilter = useCallback((filter: CloudFilter): void => {
    setFilters((prev) => (prev.includes(filter) ? prev.filter((f) => f !== filter) : [...prev, filter]));
  }, []);
  const clearFilters = useCallback((): void => setFilters([]), []);
  const retryCloud = useCallback((): void => {
    void cloudQuery.refetch();
  }, [cloudQuery]);
  const requestDownload = useCallback(
    (entry: OnDeviceModelInfo): void => setDialog({ kind: "download", entry, isCompacted: IS_COMPACTED }),
    [],
  );
  const dismissDialog = useCallback((): void => setDialog(null), []);
  const confirmDialog = useCallback((): void => {
    if (dialog?.kind === "remove") dialog.models.forEach((m) => remove(m.name));
    else if (dialog?.kind === "cancel") cancel(dialog.model);
    else if (dialog?.kind === "download") pull(dialog.entry.model);
    setDialog(null);
  }, [dialog, remove, cancel, pull]);

  const status: CloudStatus = !isAuthenticated
    ? "signedOut"
    : cloudQuery.isLoading
    ? "loading"
    : cloudQuery.isError && cloudModels.length === 0
      ? cloudQuery.error instanceof NetworkError
        ? "offline"
        : "error"
      : cloudModels.length === 0
        ? "empty"
        : "ready";

  return (
    <ModelPickerView
      visible={visible}
      onClose={onClose}
      page={page}
      onPageChange={setPage}
      isDefaultMode={isDefaultMode}
      tab={tab}
      onTabChange={setTab}
      query={query}
      onQueryChange={setQuery}
      libraryQuery={libraryQuery}
      onLibraryQueryChange={setLibraryQuery}
      isOnDeviceEnabled={isOnDeviceEnabled}
      activeName={activeModel?.name}
      confirmingName={confirmingName}
      cloud={{ status, list, filters, onToggleFilter: toggleFilter, onClearFilters: clearFilters, onRetry: retryCloud,
        // On-device only: Sign In runs Consent again, once the sheet has closed.
        onSignIn: (): void => {
          onClose();
          setTimeout(startSignIn, timingsNamed.sheetCloseTail);
        },
      }}
      onPickCloud={handlePick}
      local={{
        installed: localModels,
        downloads,
        preparingName,
        removedName,
        freeBytes,
        retryable,
        appleState,
        actions: {
          onUse: handlePick,
          onSetDefault: handleSetDefault,
          onRemove: (models): void => setDialog({ kind: "remove", models }),
          onResume: resume,
          onPause: pause,
          onCancelDownload: (model): void =>
            setDialog({ kind: "cancel", model, completedBytes: downloads.get(model)?.completed ?? 0 }),
          canPause: canPauseOnDevicePull(),
        },
      }}
      library={{
        catalog: catalogQuery.data ?? [],
        isLoading: catalogQuery.isLoading,
        onRequestDownload: requestDownload,
        onResume: resume,
        isFitsOnly,
        onToggleFits: (): void => setIsFitsOnly((prev) => !prev),
      }}
      dialog={dialog}
      onDialogConfirm={confirmDialog}
      onDialogDismiss={dismissDialog}
    />
  );
}
