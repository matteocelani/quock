// New chat entry — creates a chat row and replaces with `/c/[newChatId]` so `/c` never sits in the back stack.

import { useRouter } from "expo-router";
import React from "react";
import { View } from "react-native";
import MessageSquareWarning from "lucide-react-native/icons/message-square-warning";
import { ChatLoading } from "@/components/chat/ChatLoading";
import { ChatNotice } from "@/components/chat/ChatNotice";
import { useCreateChat } from "@/modules/chat/hooks/useCreateChat";
import { takeOpenedChatId } from "@/lib/notifications/answerNotification";

export default function NewChatRoute(): React.ReactElement {
  const router = useRouter();
  const { mutateAsync } = useCreateChat();
  const [hasFailed, setHasFailed] = React.useState(false);
  // Guard against React 19 strict-mode double-invocation re-firing the mutation.
  const startedRef = React.useRef(false);
  const createChat = React.useCallback(async (): Promise<void> => {
    setHasFailed(false);
    try {
      // A notification tap that launched the app lands here first: it opens that chat, not a new one.
      const openedChatId = await takeOpenedChatId();
      if (openedChatId !== null) {
        router.replace(`/c/${openedChatId}`);
        return;
      }
      // A new chat is created with a NULL model column, so it follows the user's global default until they pin one; no carry-over from the previous chat to clear.
      const newChatId = await mutateAsync();
      router.replace(`/c/${newChatId}`);
    } catch (err) {
      console.warn("useCreateChat failed", err);
      // Don't navigate: `/c` is the creator route and `/` redirects back to it, so either would strand the user.
      // The notice below is the only report: no toast doubles it.
      setHasFailed(true);
    }
  }, [mutateAsync, router]);
  React.useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void createChat();
  }, [createChat]);
  if (hasFailed) {
    return (
      <View className="flex-1 bg-background">
        {/* design: 70-system.html#System · new chat failed */}
        <ChatNotice
          icon={MessageSquareWarning}
          title="Couldn’t start a new chat"
          message="Something went wrong on this iPhone. Try again in a moment."
          primary={{ label: "Try Again", onPress: (): void => void createChat() }}
          testID="new-chat-failed"
        />
      </View>
    );
  }
  // ChatLoading holds the spinner back itself, so a fast creation never flashes it.
  return (
    <View className="flex-1 bg-background">
      <ChatLoading />
    </View>
  );
}
