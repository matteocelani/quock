// Delete a chat behind the Undo toast: the row leaves the list at once, the real delete runs when the window passes.

import { useCallback, useEffect } from "react";
import { AppState } from "react-native";
import { useToast } from "@/lib/hooks/useToast";
import type { ChatId } from "@/lib/types/ids";
import { useDeleteChat } from "@/modules/chat/hooks/useDeleteChat";
import { pendingDeletes } from "@/modules/chat/stores/pendingDelete.store";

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
          toast({
            title: "Couldn't delete the chat.",
            description: "Quock couldn't save the change on this iPhone.",
            tone: "error",
            action: {
              label: "Try Again",
              onPress: (): void => {
                mutateAsync(id).catch((retryErr: unknown) => {
                  console.warn("useDeleteChatWithUndo: retry failed", retryErr);
                });
              },
            },
          });
        }
      });
      toast({
        title: "Chat deleted",
        tone: "success",
        action: {
          label: "Undo",
          onPress: (): void => {
            pendingDeletes.undo(id);
          },
        },
      });
    },
    [mutateAsync, toast],
  );
}
