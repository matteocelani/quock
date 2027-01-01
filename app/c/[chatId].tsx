// Chat home route: reads the dynamic segment, brands it as a `ChatId`, and renders <ChatHome>; a search hit adds the message to open.

import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect } from "react";
import { ChatHome } from "@/components/chat/ChatHome";
import { chatUnavailableState } from "@/components/chat/chatStates";
import { NoticeScreen } from "@/components/layout/NoticeScreen";
import { MacModelsLink } from "@/components/mac/MacModelsLink";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import { useOverlayStore } from "@/lib/stores/overlay.store";
import { asChatId, asMessageId } from "@/lib/types/ids";
import type { SearchHitTarget } from "@/modules/chat/types";

// The Models view was a page beside the chats until it became a window of its own.
const OLD_MODELS_PAGE = "models";

// A message without a term is a tapped answer notification: the chat opens at that reply and marks nothing.
function parseHit(messageId: string | undefined, q: string | undefined): SearchHitTarget | undefined {
  const id = Number(messageId);
  if (!Number.isInteger(id) || id <= 0) return undefined;
  return { messageId: asMessageId(id), query: q ?? "" };
}

export default function ChatRoute(): React.ReactElement {
  const router = useRouter();
  const { chatId, messageId, q, picker } = useLocalSearchParams<{ chatId: string; messageId?: string; q?: string; picker?: string }>();
  const openModelPicker = useOverlayStore((s) => s.openModelPicker);
  // The on-device first run lands here asking for the picker on Local: it opens once, then the param is dropped.
  // The Mac has no such sheet: its chat section answers with the download sheet.
  useEffect(() => {
    if (picker !== "local" || IS_MAC_BUILD) return;
    openModelPicker("default", "local");
    router.setParams({ picker: undefined });
  }, [openModelPicker, picker, router]);
  if (chatId === undefined || chatId === "") {
    return <NoticeScreen {...chatUnavailableState((): void => router.replace("/c"))} />;
  }
  if (chatId === OLD_MODELS_PAGE) return IS_MAC_BUILD ? <MacModelsLink /> : <Redirect href="/c" />;
  const hit = parseHit(messageId, q);
  return <ChatHome chatId={asChatId(chatId)} shouldTrackOpen {...(hit !== undefined ? { highlight: hit } : {})} />;
}
