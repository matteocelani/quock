// The model sheet's view-model: the cloud list, the models on this device, the downloads and the chat's model, the
// sheet's own page, tab, searches and alert. Returns plain data and callbacks shaped as `ModelPickerView` takes them.

import { useCallback, useEffect, useMemo, useState } from "react";
import { toAsyncStatus, type AsyncStatus } from "@/lib/hooks/asyncStatus";
import { modelReadyToast } from "@/lib/hooks/toastCatalog";
import { useHaptics } from "@/lib/hooks/useHaptics";
import { useToast } from "@/lib/hooks/useToast";
import { canPauseOnDevicePull, isOnDeviceSupported, type OnDeviceModelInfo } from "@/lib/onDevice/onDeviceLLM";
import type { AppleIntelligenceState } from "@/lib/onDevice/appleIntelligence";
import { useOverlayStore, useOverlayStoreApi } from "@/lib/stores/overlay.store";
import { timingsNamed } from "@/lib/design/tokens";
import type { ChatId } from "@/lib/types/ids";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { useStartSignIn } from "@/modules/auth/hooks/useStartSignIn";
import type { CloudModel } from "@/modules/models/api/models";
import { SHEET_CLOSE_DELAY_MS } from "@/modules/models/constants";
import { useAppleIntelligence } from "@/modules/models/hooks/useAppleIntelligence";
import { useAvailableModels } from "@/modules/models/hooks/useAvailableModels";
import { useChatModel } from "@/modules/models/hooks/useChatModel";
import { useCloudModels } from "@/modules/models/hooks/useCloudModels";
import { type OnDeviceModelReady, useCreateOnDeviceModel } from "@/modules/models/hooks/useCreateOnDeviceModel";
import { useDeleteOnDeviceModel } from "@/modules/models/hooks/useDeleteOnDeviceModel";
import { useFreeDiskSpace } from "@/modules/models/hooks/useFreeDiskSpace";
import { useModelDetailsForPicker } from "@/modules/models/hooks/useModelDetailsForPicker";
import { useListOnDeviceCatalog } from "@/modules/models/hooks/useOnDeviceModels";
import { useRetryWhenSpaceFrees } from "@/modules/models/hooks/useRetryWhenSpaceFrees";
import { useSelectedModel } from "@/modules/models/hooks/useSelectedModel";
import { buildCloudList, type CloudFilter, type CloudList } from "@/modules/models/lib/cloudList";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import { formatModelBytes } from "@/modules/models/lib/localModels";
import {
  IS_COMPACTED,
  confirmSteps,
  openingTab,
  partitionModels,
  resumeKind,
  toggleFilter,
  type PickerDialog,
  type PickerPage,
  type PickerTab,
} from "@/modules/models/lib/modelPicker";
import { useOnDeviceDownloadsStore, type OnDeviceDownload } from "@/modules/models/stores/onDeviceDownloads.store";
import { useOnDevicePreparingStore } from "@/modules/models/stores/onDevicePreparing.store";

export interface UseModelPickerOptions {
  // The open chat, pinned to in "current" mode; null while one is being created, when a pick moves the default.
  chatId: ChatId | null;
  isOpen: boolean;
  onClose: () => void;
  // Pins a model that finished downloading to the chat on screen (a toast's Use); the chat module owns that write.
  onUseReadyModel: (model: string) => void;
}

export interface UseModelPickerResult {
  page: PickerPage;
  onPageChange: (page: PickerPage) => void;
  isDefaultMode: boolean;
  tab: PickerTab;
  onTabChange: (tab: PickerTab) => void;
  query: string;
  onQueryChange: (query: string) => void;
  libraryQuery: string;
  onLibraryQueryChange: (query: string) => void;
  isOnDeviceEnabled: boolean;
  activeName: string | undefined;
  confirmingName: string | null;
  cloud: {
    isSignedIn: boolean;
    status: AsyncStatus;
    error: Error | null;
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
    retryable: ReadonlySet<string>;
    appleState: AppleIntelligenceState;
    actions: {
      onUse: (model: CloudModel) => void;
      onSetDefault: (model: CloudModel) => void;
      onRemove: (models: readonly CloudModel[]) => void;
      onResume: (model: string) => void;
      onPause: (model: string) => void;
      onCancelDownload: (model: string) => void;
      canPause: boolean;
    };
  };
  library: {
    catalog: readonly OnDeviceModelInfo[];
    isLoading: boolean;
    onRequestDownload: (entry: OnDeviceModelInfo) => void;
    onResume: (model: string) => void;
    isFitsOnly: boolean;
    onToggleFits: () => void;
  };
  dialog: PickerDialog | null;
  onDialogConfirm: () => void;
  onDialogDismiss: () => void;
}

// The model in use as it stood when a pick landed (undefined: none was).
interface HeldInUse {
  name: string | undefined;
}

export function useModelPicker({ chatId, isOpen, onClose, onUseReadyModel }: UseModelPickerOptions): UseModelPickerResult {
  const modelsQuery = useAvailableModels();
  const cloudQuery = useCloudModels();
  const { isAuthenticated } = useAuth();
  const startSignIn = useStartSignIn();
  const isOnDeviceEnabled = isOpen && isOnDeviceSupported();
  const appleState = useAppleIntelligence();
  const toast = useToast();
  const overlay = useOverlayStoreApi();
  const announceReady = useCallback(
    ({ model, totalBytes }: OnDeviceModelReady): void => {
      // The picker's row already says it while the picker is open; finished elsewhere, a toast says it and offers Use.
      if (overlay.getState().open?.kind === "modelPicker") return;
      toast(modelReadyToast(formatModelName(model), formatModelBytes(totalBytes), (): void => onUseReadyModel(model)));
    },
    [overlay, onUseReadyModel, toast],
  );
  const { pull, pause, cancel, redownload } = useCreateOnDeviceModel(announceReady);
  const { remove } = useDeleteOnDeviceModel();
  const downloads = useOnDeviceDownloadsStore((s) => s.downloads);
  const preparingName = useOnDevicePreparingStore((s) => s.model);
  const mode = useOverlayStore((s) => s.modelPicker.mode);
  // "default" writes the persisted preference; "current" pins the model to this chat (chats.model).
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
  const [filters, setFilters] = useState<readonly CloudFilter[]>([]);
  // The model being confirmed before the sheet closes (checked on a local row).
  const [confirmingName, setConfirmingName] = useState<string | null>(null);
  // The model in use when a pick lands, held until the sheet reopens: the picked row confirms where it was tapped and
  // nothing moves into the In use row while the sheet closes.
  const [heldInUse, setHeldInUse] = useState<HeldInUse | null>(null);
  const [dialog, setDialog] = useState<PickerDialog | null>(null);

  // Every open lands on the full, unfiltered list.
  useEffect(() => {
    if (isOpen) {
      setConfirmingName(null);
      setHeldInUse(null);
      setFilters([]);
      setQuery("");
      setLibraryQuery("");
      setIsFitsOnly(true);
      setPage("list");
      setDialog(null);
    }
  }, [isOpen]);

  const { cloud: cloudModels, local: localModels } = useMemo(() => partitionModels(modelsQuery.data ?? []), [modelsQuery.data]);
  // Asked for only while open: the sheet is mounted for the whole session, so an unconditional list would fire one
  // `/api/show` per model at launch for nobody.
  const details = useModelDetailsForPicker(cloudModels, isOpen);
  const inUseName = heldInUse === null ? activeModel?.name : heldInUse.name;
  const list = useMemo(
    () => buildCloudList({ models: cloudModels, details, filters, query, inUseName }),
    [cloudModels, details, filters, query, inUseName],
  );
  const catalogQuery = useListOnDeviceCatalog(isOnDeviceEnabled && page === "library");
  const freeBytes = useFreeDiskSpace(isOnDeviceEnabled, `${localModels.length}:${downloads.size}`);
  const resume = useCallback(
    (model: string): void => {
      if (resumeKind(downloads.get(model)) === "redownload") redownload(model);
      else pull(model);
    },
    [downloads, pull, redownload],
  );
  const retryable = useRetryWhenSpaceFrees(isOnDeviceEnabled, downloads, pull);

  useEffect(() => {
    if (!isOpen) return;
    setTab(
      openingTab({
        requested: overlay.getState().modelPicker.tab,
        isActiveOnDevice: activeModel?.isOnDevice === true,
        hasRemovedModel: removedName !== null,
        isOnDeviceEnabled,
      }),
    );
    // Only on open: a pick must not flip the tab under the user.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const haptics = useHaptics();
  // A model picked plays Selection, and only through useHaptics, so Settings › Haptics silences it.
  const confirmPick = useCallback(
    (m: CloudModel, write: (model: CloudModel) => void): void => {
      setHeldInUse({ name: activeModel?.name });
      write(m);
      setConfirmingName(m.name);
      haptics.selection();
      setTimeout(() => onClose(), SHEET_CLOSE_DELAY_MS);
    },
    [activeModel?.name, haptics, onClose],
  );
  const handlePick = useCallback((m: CloudModel): void => confirmPick(m, writeModel), [confirmPick, writeModel]);
  const handleSetDefault = useCallback(
    (m: CloudModel): void => confirmPick(m, defaultModel.setModel),
    [confirmPick, defaultModel.setModel],
  );
  const onToggleFilter = useCallback((filter: CloudFilter): void => setFilters((prev) => toggleFilter(prev, filter)), []);
  const onClearFilters = useCallback((): void => setFilters([]), []);
  const onRetry = useCallback((): void => {
    void cloudQuery.refetch();
  }, [cloudQuery]);
  const onRequestDownload = useCallback(
    (entry: OnDeviceModelInfo): void => setDialog({ kind: "download", entry, isCompacted: IS_COMPACTED }),
    [],
  );
  const onDialogDismiss = useCallback((): void => setDialog(null), []);
  const onDialogConfirm = useCallback((): void => {
    const run = { remove, cancel, pull };
    confirmSteps(dialog).forEach((step) => run[step.op](step.model));
    setDialog(null);
  }, [dialog, remove, cancel, pull]);

  return {
    page,
    onPageChange: setPage,
    isDefaultMode,
    tab,
    onTabChange: setTab,
    query,
    onQueryChange: setQuery,
    libraryQuery,
    onLibraryQueryChange: setLibraryQuery,
    isOnDeviceEnabled,
    activeName: activeModel?.name,
    confirmingName,
    cloud: {
      isSignedIn: isAuthenticated,
      status: toAsyncStatus(cloudQuery, cloudModels.length > 0),
      error: cloudQuery.error,
      list,
      filters,
      onToggleFilter,
      onClearFilters,
      onRetry,
      // On-device only: Sign In runs Consent again, once the sheet has closed.
      onSignIn: (): void => {
        onClose();
        setTimeout(startSignIn, timingsNamed.sheetCloseTail);
      },
    },
    onPickCloud: handlePick,
    local: {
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
    },
    library: {
      catalog: catalogQuery.data ?? [],
      isLoading: catalogQuery.isLoading,
      onRequestDownload,
      onResume: resume,
      isFitsOnly,
      onToggleFits: (): void => setIsFitsOnly((prev) => !prev),
    },
    dialog,
    onDialogConfirm,
    onDialogDismiss,
  };
}
