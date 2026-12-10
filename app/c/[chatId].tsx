// Chat home route: reads the dynamic segment, brands it as a `ChatId`, and renders <ChatHome>; a search hit adds the message to open.

import { useLocalSearchParams, useRouter } from "expo-router";
import React from "react";
import { View } from "react-native";
import { ChatHome } from "@/components/chat/ChatHome";
import { chatUnavailableState } from "@/components/chat/chatStates";
import { StateView } from "@/components/patterns/StateView";
import { asChatId, asMessageId } from "@/lib/types/ids";
import { useTrackOpenChat } from "@/modules/chat/hooks/useTrackOpenChat";
import type { SearchHitTarget } from "@/modules/chat/types";

// A message without a term is a tapped answer notification: the chat opens at that reply and marks nothing.
function parseHit(messageId: string | undefined, q: string | undefined): SearchHitTarget | undefined {
  const id = Number(messageId);
  if (!Number.isInteger(id) || id <= 0) return undefined;
  return { messageId: asMessageId(id), query: q ?? "" };
}

// Split from the route so the tracking hook only runs once there is a real id.
function OpenChat({ chatId, hit }: { chatId: string; hit: SearchHitTarget | undefined }): React.ReactElement {
  const id = asChatId(chatId);
  useTrackOpenChat(id);
  return <ChatHome chatId={id} {...(hit !== undefined ? { highlight: hit } : {})} />;
}

export default function ChatRoute(): React.ReactElement {
  const router = useRouter();
  const { chatId, messageId, q } = useLocalSearchParams<{ chatId: string; messageId?: string; q?: string }>();
  if (chatId === undefined || chatId === "") {
    return (
      <View className="flex-1 bg-background">
        <StateView layout="screen" {...chatUnavailableState((): void => router.replace("/c"))} />
      </View>
    );
  }
  return <OpenChat chatId={chatId} hit={parseHit(messageId, q)} />;
}
