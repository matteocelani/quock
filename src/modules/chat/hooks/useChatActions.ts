// Share, rename and pin for one chat, shared by the header's More menu and the drawer's rows. A failure toasts with
// Try Again; success needs no toast, since the row or the title already shows the change.

import { useCallback, useMemo } from "react";
import { useDb } from "@/lib/contexts/DbContext";
import { chatChangeFailedToast, nothingToShareToast, shareFailedToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import { shareItems } from "@/lib/mac/shareItems";
import type { ChatId } from "@/lib/types/ids";
import { useRenameChat } from "@/modules/chat/hooks/useRenameChat";
import { useUpdateChatPinned } from "@/modules/chat/hooks/useUpdateChatPinned";
import { chatTranscript } from "@/modules/chat/lib/chatTranscript";

export interface ChatActions {
  share: (id: ChatId) => void;
  rename: (id: ChatId, title: string) => void;
  setPinned: (id: ChatId, isPinned: boolean) => void;
}

export function useChatActions(): ChatActions {
  const { messages } = useDb();
  const toast = useToast();
  const { mutate: renameChat } = useRenameChat();
  const { mutate: updatePinned } = useUpdateChatPinned();
  // Read when asked, not subscribed: a live chat query would re-render the caller on every streamed token.
  const share = useCallback(
    function shareChat(id: ChatId): void {
      messages
        .listByChat(id)
        .then((rows) => {
          const transcript = chatTranscript(rows);
          if (transcript.length === 0) {
            toast(nothingToShareToast());
            return;
          }
          return shareItems({ message: transcript });
        })
        .catch((err: unknown) => {
          console.warn("useChatActions: share failed", err);
          toast(shareFailedToast((): void => shareChat(id)));
        });
    },
    [messages, toast],
  );
  const rename = useCallback(
    (id: ChatId, title: string): void => {
      renameChat(
        { id, title },
        {
          onError: (err: Error) => {
            console.warn("useChatActions: failed to rename", err);
            toast(chatChangeFailedToast("rename", (): void => renameChat({ id, title })));
          },
        },
      );
    },
    [renameChat, toast],
  );
  const setPinned = useCallback(
    (id: ChatId, isPinned: boolean): void => {
      updatePinned(
        { id, isPinned },
        {
          onError: (err: Error) => {
            console.warn("useChatActions: failed to update pin", err);
            toast(chatChangeFailedToast(isPinned ? "pin" : "unpin", (): void => updatePinned({ id, isPinned })));
          },
        },
      );
    },
    [toast, updatePinned],
  );
  return useMemo<ChatActions>(() => ({ share, rename, setPinned }), [rename, setPinned, share]);
}
