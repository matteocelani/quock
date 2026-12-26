// The model picker hook's contract: what `ModelPickerView` is handed and what opens it.

import type { AsyncStatus } from "@/lib/hooks/asyncStatus";
import type { AppleIntelligenceState } from "@/lib/onDevice/appleIntelligence";
import type { ChatId } from "@/lib/types/ids";
import type { CloudModel } from "@/modules/models/api/models";
import type { CloudFilter, CloudList } from "@/modules/models/lib/cloudList";
import type { LibraryModel, LibrarySize } from "@/modules/models/lib/localLibrary";
import type { PickerDialog, PickerPage, PickerTab } from "@/modules/models/lib/modelPicker";
import type { OnDeviceDownload } from "@/modules/models/stores/onDeviceDownloads.store";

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
  isLibraryEnabled: boolean;
  canUseLocalModel: boolean;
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
    models: readonly LibraryModel[];
    isLoading: boolean;
    error: unknown;
    onRetry: () => void;
    checkingModel: string | null;
    onRequestDownload: (size: LibrarySize) => void;
    onResume: (model: string) => void;
    isFitsOnly: boolean;
    onToggleFits: () => void;
  };
  dialog: PickerDialog | null;
  onDialogConfirm: () => void;
  onDialogDismiss: () => void;
}
