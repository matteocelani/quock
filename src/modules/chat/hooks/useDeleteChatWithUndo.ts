// Delete a chat behind the Undo toast: the row leaves the list at once, the real delete runs when the window passes.

import { useCallback, useEffect } from "react";
import { AppState } from "react-native";
import { chatChangeFailedToast, chatDeletedToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import { useToastStore } from "@/lib/stores/toast.store";
import type { ChatId } from "@/lib/types/ids";
import { useDeleteChat } from "@/modules/chat/hooks/useDeleteChat";
import { pendingDeletes, usePendingDeleteStore } from "@/modules/chat/stores/pendingDelete.store";

// design: 40-chats.html#Chats · deleted with undo
export function useDeleteChatWithUndo(): (id: ChatId) => void {
  const { mutateAsync } = useDeleteChat();
  const toast = useToast();
  // Nothing may be lost if the app is suspended inside the window.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") pendingDeletes.flush();
    });
    return (): void => sub.remove();
  }, []);
  return useCallback(
    (id: ChatId): void => {
      pendingDeletes.schedule(id, async () => {
        try {
          await mutateAsync(id);
        } catch (err) {
          console.warn("useDeleteChatWithUndo: failed to delete", err);
          toast(
            chatChangeFailedToast("delete", (): void => {
              mutateAsync(id).catch((retryErr: unknown) => {
                console.warn("useDeleteChatWithUndo: retry failed", retryErr);
              });
            }),
          );
        }
      });
      const { show, dismiss } = useToastStore.getState();
      const toastId = show(
        chatDeletedToast((): void => {
          pendingDeletes.undo(id);
        }),
      );
      // The Mac's Edit menu can undo it too, and a suspended app deletes at once: an Undo left up would do nothing.
      const stop = usePendingDeleteStore.subscribe(({ hiddenIds }) => {
        if (hiddenIds.includes(id)) return;
        stop();
        dismiss(toastId);
      });
    },
    [mutateAsync, toast],
  );
}
