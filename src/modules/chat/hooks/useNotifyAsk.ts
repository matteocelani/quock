// The in-context ask, shown once: the first time someone leaves a chat while its reply is still coming. Notify Me turns
// answer notifications on (and raises iOS's own alert); ignoring the toast asks nothing again.

import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { notifyFailedToast } from "@/lib/hooks/toastCatalog";
import { notificationsDeniedToast, notifyAskToast } from "@/lib/hooks/systemToasts";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { useToast } from "@/lib/hooks/useToast";
import {
  isAnswerNotificationSupported,
  requestAnswerNotificationPermission,
} from "@/lib/notifications/answerNotification";
import { useSettingsStore } from "@/lib/stores/settings.store";
import type { ChatId } from "@/lib/types/ids";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";

const UNTITLED_CHAT = "This chat";

export function useNotifyAsk(): (leavingChatId: ChatId | null) => void {
  const toast = useToast();
  const queryClient = useQueryClient();
  return useCallback(
    (leavingChatId): void => {
      if (leavingChatId === null || !isAnswerNotificationSupported) return;
      const settings = useSettingsStore.getState();
      if (settings.isAnswerNotificationEnabled || settings.hasAskedAnswerNotification) return;
      if (!useStreamingStore.getState().streamingChatIds.has(leavingChatId)) return;
      settings.setHasAskedAnswerNotification(true);
      // Empty until the first reply names the chat, which is when this usually asks.
      const title =
        queryClient.getQueryData<UseChatData>(queryKeys.chat(leavingChatId))?.chat.title ||
        UNTITLED_CHAT;
      const turnOn = (): void => {
        requestAnswerNotificationPermission()
          .then((isGranted) => {
            useSettingsStore.getState().setAnswerNotificationEnabled(isGranted);
            if (!isGranted) toast(notificationsDeniedToast());
          })
          .catch((err: unknown) => {
            console.warn("[notifications] the in-context ask failed:", err);
            toast(notifyFailedToast(turnOn));
          });
      };
      toast(notifyAskToast(title, turnOn));
    },
    [queryClient, toast],
  );
}
