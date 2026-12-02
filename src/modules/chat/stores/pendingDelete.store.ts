// Chat ids hidden while their delete waits out the Undo window. Volatile: the app commits on background first.

import { create } from "zustand";
import { TOAST_UNDO_DURATION_MS } from "@/lib/constants/magic-numbers";
import type { ChatId } from "@/lib/types/ids";
import {
  createPendingDeletes,
  type PendingDeletes,
} from "@/modules/chat/lib/pendingDeletes";

interface PendingDeleteState {
  hiddenIds: readonly ChatId[];
}

export const usePendingDeleteStore = create<PendingDeleteState>(() => ({
  hiddenIds: [],
}));

export const pendingDeletes: PendingDeletes = createPendingDeletes(
  TOAST_UNDO_DURATION_MS,
  (hiddenIds) => {
    usePendingDeleteStore.setState({ hiddenIds });
  },
);
