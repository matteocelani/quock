// New chat entry — creates a chat row and replaces with `/c/[newChatId]` so `/c` never sits in the back stack.

import { useLocalSearchParams, useRouter } from "expo-router";
import React from "react";
import { View } from "react-native";
import { newChatFailedState } from "@/components/chat/chatStates";
import { AsyncContent } from "@/components/patterns/AsyncContent";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import { useCreateChat } from "@/modules/chat/hooks/useCreateChat";
import { takeOpenedChat } from "@/lib/notifications/answerNotification";

export default function NewChatRoute(): React.ReactElement {
  const router = useRouter();
  // Carried on to the new chat, which opens the model picker it asks for (the on-device first run).
  const { picker } = useLocalSearchParams<{ picker?: string }>();
  const { mutateAsync } = useCreateChat();
  const [hasFailed, setHasFailed] = React.useState(false);
  // Guard against React 19 strict-mode double-invocation re-firing the mutation.
  const startedRef = React.useRef(false);
  const createChat = React.useCallback(async (): Promise<void> => {
    setHasFailed(false);
    try {
      // A notification tap that launched the app lands here first: it opens that chat at the reply, not a new one.
      const opened = await takeOpenedChat();
      if (opened !== null) {
        router.replace(
          opened.messageId === null
            ? `/c/${opened.chatId}`
            : { pathname: "/c/[chatId]", params: { chatId: opened.chatId, messageId: String(opened.messageId) } },
        );
        return;
      }
      // A new chat is created with a NULL model column, so it follows the user's global default until they pin one; no carry-over from the previous chat to clear.
      const newChatId = await mutateAsync();
      router.replace(
        picker === undefined ? `/c/${newChatId}` : { pathname: "/c/[chatId]", params: { chatId: newChatId, picker } },
      );
    } catch (err) {
      console.warn("useCreateChat failed", err);
      // Don't navigate: `/c` is the creator route and `/` redirects back to it, so either would strand the user.
      // The notice below is the only report: no toast doubles it.
      setHasFailed(true);
    }
  }, [mutateAsync, picker, router]);
  React.useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void createChat();
  }, [createChat]);
  // Waits behind a deferred spinner, so a fast creation never flashes it; a failure draws its notice, with no composer.
  return (
    <View className={IS_MAC_BUILD ? "flex-1" : "flex-1 bg-background"}>
      <AsyncContent
        status={hasFailed ? "error" : "loading"}
        retry={(): void => void createChat()}
        layout="screen"
        loading="spinner"
        failed={(_error, retry) => newChatFailedState(retry)}
      />
    </View>
  );
}
