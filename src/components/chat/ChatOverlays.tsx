// The window's chat overlays, mounted once above the routes: what the overlay store has open is drawn here, through
// the Presenter each one owns. The excerpt menu stays on ChatScreen, which it is anchored to.

import { useGlobalSearchParams, useSegments } from "expo-router";
import React, { useCallback, useEffect } from "react";
import { ChatActionsMenu } from "@/components/chat/ChatActionsMenu";
import { PhotoViewer } from "@/components/chat/PhotoViewer";
import { SourcesSheet } from "@/components/chat/SourcesSheet";
import { ModelPickerSheet } from "@/components/models/ModelPickerSheet";
import { useOverlayStore } from "@/lib/stores/overlay.store";
import { asChatId, type ChatId } from "@/lib/types/ids";
import { useChatCommands } from "@/modules/chat/hooks/useChatCommands";
import { useGetMessageExtras } from "@/modules/chat/hooks/useGetMessageExtras";
import { photoStamp } from "@/modules/chat/lib/photoStamp";

const NO_SOURCES: readonly never[] = [];

interface ReplySourcesProps {
  chatId: ChatId | null;
}

// The reply the sheet lists is resolved by id from the chat's extras; the last one stays drawn while the sheet slides out.
function ReplySources({ chatId }: ReplySourcesProps): React.ReactElement {
  const isOpen = useOverlayStore((s) => s.open?.kind === "sources");
  const messageId = useOverlayStore((s) => s.sourcesMessageId);
  const close = useOverlayStore((s) => s.close);
  const extras = useGetMessageExtras(chatId);
  const sources = messageId === null ? NO_SOURCES : (extras.get(messageId)?.sources ?? NO_SOURCES);
  return <SourcesSheet isOpen={isOpen && sources.length > 0} sources={sources} onClose={(): void => close("sources")} />;
}

// A photo belongs to the chat it was opened in: ChatHome closes it when that chat goes.
function ChatPhoto(): React.ReactElement {
  const isOpen = useOverlayStore((s) => s.open?.kind === "photo");
  // The last photo stays drawn while the viewer fades out.
  const photo = useOverlayStore((s) => s.photo);
  const close = useOverlayStore((s) => s.close);
  const stepPhoto = useOverlayStore((s) => s.stepPhoto);
  return (
    <PhotoViewer
      isOpen={isOpen}
      uri={photo?.uri ?? ""}
      filename={photo?.filename ?? ""}
      stamp={photo === null ? "" : photoStamp(photo.sentAt, new Date())}
      onClose={(): void => close("photo")}
      {...((photo?.siblings?.length ?? 0) > 1 ? { onStep: stepPhoto } : {})}
    />
  );
}

export function ChatOverlays(): React.ReactElement {
  // Null on `/c` while a chat is being made, and on Settings, whose picker moves the default model.
  const { chatId: rawChatId } = useGlobalSearchParams<{ chatId?: string }>();
  const isOverSettings = useSegments()[0] === "settings";
  const chatId: ChatId | null =
    isOverSettings || rawChatId === undefined || rawChatId === "" ? null : asChatId(rawChatId);
  const isModelPickerOpen = useOverlayStore((s) => s.open?.kind === "modelPicker");
  // A pick from the header's system menu opens nothing here: the item only runs, and only on the chat it was made on.
  const isChatMenuOpen = useOverlayStore(
    (s) => s.open?.kind === "chatMenu" && s.open.pick === undefined,
  );
  const pickedChatItem = useOverlayStore((s) =>
    s.open?.kind === "chatMenu" && s.open.pick?.chatId === chatId
      ? s.open.pick.itemId
      : null,
  );
  const closeOverlay = useOverlayStore((s) => s.close);
  const closeModelPicker = useCallback((): void => closeOverlay("modelPicker"), [closeOverlay]);
  const closeChatMenu = useCallback((): void => closeOverlay("chatMenu"), [closeOverlay]);
  // A pick made on another chat is dropped at once: kept, it would run when that chat opened again.
  const hasStalePick = useOverlayStore(
    (s) =>
      s.open?.kind === "chatMenu" &&
      s.open.pick !== undefined &&
      s.open.pick.chatId !== chatId,
  );
  useEffect(() => {
    if (hasStalePick) closeChatMenu();
  }, [hasStalePick, closeChatMenu]);
  // A deleted chat leaves for a new one, as New chat does.
  const { newChat } = useChatCommands(chatId);
  return (
    <>
      {chatId !== null ? (
        <ChatActionsMenu
          isOpen={isChatMenuOpen}
          chatId={chatId}
          onClose={closeChatMenu}
          onDeleted={newChat}
          pickedItemId={pickedChatItem}
        />
      ) : null}
      <ModelPickerSheet isOpen={isModelPickerOpen} onClose={closeModelPicker} chatId={chatId} />
      <ReplySources chatId={chatId} />
      <ChatPhoto />
    </>
  );
}
