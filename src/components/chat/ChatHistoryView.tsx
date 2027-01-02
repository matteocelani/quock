// The chats drawer's content: title and search, the bucketed list (or its loading, empty, failed and search states) and the profile row. Pure UI: the container feeds it data and actions.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Keyboard, View } from "react-native";
import Reanimated, { useAnimatedStyle } from "react-native-reanimated";
import { useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import Search from "lucide-react-native/icons/search";
import { useDevice } from "@/lib/device/DeviceProvider";
import { keyboardOverlap, useKeyboardGap } from "@/lib/device/keyboardOverlap";
import { chatsEmptyState, chatsFailedState } from "@/components/chat/chatStates";
import { ChatDrawerHeader } from "@/components/chat/ChatDrawerHeader";
import { ChatDrawerProfile } from "@/components/chat/ChatDrawerProfile";
import { ChatHistoryList, ChatSearchResults } from "@/components/chat/ChatHistoryList";
import { type ChatRowFrame } from "@/components/chat/ChatRow";
import { ChatRenameAlert } from "@/components/chat/ChatRenameAlert";
import { ChatRowMenu, type ChatRowMenuTarget } from "@/components/chat/ChatRowMenu";
import { AsyncContent } from "@/components/patterns/AsyncContent";
import { StateView } from "@/components/patterns/StateView";
import { anchorRelativeTo } from "@/lib/geometry/anchorRect";
import type { AsyncStatus } from "@/lib/hooks/asyncStatus";
import { groupChats, searchChats, type Bucket, type SearchHit } from "@/modules/chat/lib/chatTimestamp";
import type { ChatSummary, MessageSearchHit } from "@/lib/db/types";
import type { ChatId } from "@/lib/types/ids";
import { useIsSidebarShown, useShellStoreApi } from "@/lib/stores/shell.store";
import type { SearchHitTarget } from "@/modules/chat/types";
import { useChatRowActions } from "@/modules/chat/hooks/useChatRowActions";

// Dev only: the state a preview frame opens in.
export interface ChatHistoryInitial {
  query?: string;
  isSearchFocused?: boolean;
  menu?: { chatId: ChatId; frame: ChatRowFrame };
  renamingChatId?: ChatId;
  swipe?: { chatId: ChatId; action: "pin" | "delete" };
  // How far the list starts scrolled.
  scrollY?: number;
}

export interface ChatHistoryViewProps {
  status: AsyncStatus;
  chats: ChatSummary[];
  // Message-text matches for the current query, fed back by the container as the query changes.
  messageHits: readonly MessageSearchHit[];
  userName: string | undefined;
  userAvatarUri: string | undefined;
  userPlan: string | undefined;
  currentChatId?: ChatId;
  initial?: ChatHistoryInitial;
  onQueryChange: (query: string) => void;
  onSelectChat: (chatId: ChatId, hit?: SearchHitTarget) => void;
  onNewChat: () => void;
  // Regular width only: puts the sidebar away.
  onHideSidebar?: () => void;
  onPin: (id: ChatId, isPinned: boolean) => void;
  onDelete: (id: ChatId) => void;
  onRename: (id: ChatId, title: string) => void;
  onShare: (id: ChatId) => void;
  onRetry: () => void;
  onOpenSettings: () => void;
}

const hasNoChats = (chats: readonly ChatSummary[]): boolean => chats.length === 0;

// A sidebar put away while its search has the keyboard would leave that keyboard up over the page. A part of its own, so
// opening the drawer does not render the list again.
function SearchKeyboardRelease(): null {
  const isShown = useIsSidebarShown();
  const shell = useShellStoreApi();
  useEffect(() => {
    // Still asked for: the overlay is only turning into the sidebar beside the page, and its search goes on.
    if (!isShown && !shell.getState().isSidebarOpen) Keyboard.dismiss();
  }, [isShown, shell]);
  return null;
}

// design: 00-components.html#Components · Drawer
// design: 40-chats.html#Chats · open
export function ChatHistoryView({
  status,
  chats,
  messageHits,
  userName,
  userAvatarUri,
  userPlan,
  currentChatId,
  initial,
  onQueryChange,
  onSelectChat,
  onNewChat,
  onHideSidebar,
  onPin,
  onDelete,
  onRename,
  onShare,
  onRetry,
  onOpenSettings,
}: ChatHistoryViewProps): React.ReactElement {
  const { insets } = useDevice();
  const [query, setQuery] = useState<string>(initial?.query ?? "");
  const [isSearchFocused, setIsSearchFocused] = useState<boolean>(initial?.isSearchFocused ?? false);
  const initialRenaming = initial?.renamingChatId !== undefined ? chats.find((c) => c.id === initial.renamingChatId) : undefined;
  const resolveChat = useCallback((id: ChatId): ChatSummary | undefined => chats.find((c) => c.id === id), [chats]);
  const rowActions = useChatRowActions<ChatRowFrame>(
    { onPin, onDelete, onRename, onShare, resolveChat },
    {
      ...(initial?.menu !== undefined ? { menu: { chatId: initial.menu.chatId, anchor: initial.menu.frame } } : {}),
      ...(initial?.renamingChatId !== undefined ? { renaming: { id: initial.renamingChatId, title: initialRenaming?.title ?? "" } } : {}),
    },
  );
  const { menu, rename } = rowActions;
  const rootRef = useRef<View>(null);
  const { open: openMenu } = menu;
  // The second read of the press, against the panel's root, so Android's viewport offset cancels out.
  const handleLongPress = useCallback(
    (chat: ChatSummary, frame: ChatRowFrame): void => {
      const root = rootRef.current;
      if (!root) return;
      root.measureInWindow((originX, originY) => {
        const anchor = anchorRelativeTo(frame, { x: originX, y: originY });
        openMenu(chat, { x: anchor.left, y: anchor.top, width: frame.width, height: frame.height });
      });
    },
    [openMenu],
  );
  // The space the keyboard takes, followed frame by frame: no-results centres in what it leaves.
  const { height: keyboardOffset } = useReanimatedKeyboardAnimation();
  const keyboardGap = useKeyboardGap();
  const keyboardPadStyle = useAnimatedStyle(() => ({ paddingBottom: keyboardOverlap(-keyboardOffset.value, keyboardGap.value) }));
  // The list fades in over the placeholder once, when the first read lands; later remounts (leaving search) just appear.
  const isFirstReadPendingRef = useRef<boolean>(status === "loading");
  const shouldFadeIn = isFirstReadPendingRef.current && status === "ready";
  useEffect(() => {
    if (status === "loading") isFirstReadPendingRef.current = true;
    else if (status === "ready") isFirstReadPendingRef.current = false;
  }, [status]);
  // Defense-in-depth: skip rows with empty title AND excerpt even before deleteEmpty runs.
  const nonEmpty = useMemo<ChatSummary[]>(
    () => chats.filter((c) => c.title.trim().length > 0 || c.excerpt.trim().length > 0),
    [chats],
  );
  const trimmedQuery = query.trim();
  const isSearching = trimmedQuery.length > 0;
  const buckets = useMemo<Bucket[]>(() => groupChats(nonEmpty), [nonEmpty]);
  const results = useMemo(
    () => searchChats(nonEmpty, trimmedQuery, messageHits),
    [nonEmpty, trimmedQuery, messageHits],
  );
  const hasResults = results.titles.length + results.messages.length > 0;
  const handleQueryChange = useCallback(
    (next: string): void => {
      setQuery(next);
      onQueryChange(next.trim());
    },
    [onQueryChange],
  );
  const handleSelectHit = useCallback(
    (hit: SearchHit): void => {
      onSelectChat(
        hit.chat.id,
        hit.messageId !== null ? { messageId: hit.messageId, query: trimmedQuery } : undefined,
      );
    },
    [onSelectChat, trimmedQuery],
  );
  const handleCancelSearch = useCallback((): void => {
    setQuery("");
    onQueryChange("");
    setIsSearchFocused(false);
    Keyboard.dismiss();
  }, [onQueryChange]);
  const isEmpty = status === "ready" && nonEmpty.length === 0;
  const isSearchMode = isSearchFocused || isSearching;
  // Read from the live rows, so a pin or rename made while the menu is up shows in it.
  const menuChat = menu.target !== null ? resolveChat(menu.target.chatId) : undefined;
  const menuProps: ChatRowMenuTarget | null =
    menu.target !== null && menuChat !== undefined
      ? {
          title: menuChat.title.length > 0 ? menuChat.title : menuChat.excerpt,
          isPinned: menuChat.isPinned,
          frame: menu.target.anchor,
        }
      : null;
  return (
    <View
      ref={rootRef}
      className="flex-1"
      // The panel slides over the orbs, so its title row starts right at the safe area, where the frames draw it.
      style={{ paddingTop: insets.top }}
    >
      <ChatDrawerHeader
        query={query}
        onQueryChange={handleQueryChange}
        isSearchMode={isSearchMode}
        isSearchDisabled={isEmpty}
        isSearchAutoFocused={initial?.isSearchFocused === true}
        onSearchFocusChange={setIsSearchFocused}
        onCancelSearch={handleCancelSearch}
        onNewChat={onNewChat}
        {...(onHideSidebar !== undefined ? { onHideSidebar } : {})}
      />
      {isSearchFocused ? <SearchKeyboardRelease /> : null}
      {/* design: 40-chats.html#Chats · loading */}
      <AsyncContent
        status={status}
        data={nonEmpty}
        retry={onRetry}
        layout="drawer"
        loading="chatList"
        failed={chatsFailedState}
        empty={chatsEmptyState()}
        isEmpty={hasNoChats}
      >
        {() => isSearching && !hasResults ? (
        // design: 40-chats.html#Chats · search no results
        <Reanimated.View className="flex-1" style={keyboardPadStyle}>
          <StateView
            layout="drawer"
            icon={Search}
            title={`No Results for “${trimmedQuery}”`}
            message="Try a different word or phrase."
            bottomInset={0}
            testID="chats-no-results"
          />
        </Reanimated.View>
      ) : isSearching ? (
        <ChatSearchResults results={results} onSelect={handleSelectHit} />
      ) : (
        <ChatHistoryList
          buckets={buckets}
          {...(currentChatId !== undefined ? { currentChatId } : {})}
          shouldFadeIn={shouldFadeIn}
          {...(initial?.scrollY !== undefined ? { initialScrollY: initial.scrollY } : {})}
          {...(initial?.swipe !== undefined ? { initialSwipe: initial.swipe } : {})}
          onTap={onSelectChat}
          onDelete={rowActions.delete}
          onLongPress={handleLongPress}
          onPin={onPin}
          onSwipeOpen={rowActions.onSwipeOpen}
        />
        )}
      </AsyncContent>
      {/* Searching hands the foot of the drawer to the keyboard, as in the frames. */}
      {isSearchMode ? null : (
        <ChatDrawerProfile name={userName} avatarUri={userAvatarUri} plan={userPlan} onPress={onOpenSettings} />
      )}
      <ChatRowMenu
        target={menuProps}
        onClose={menu.close}
        onClosed={menu.onClosed}
        onPin={menu.pin}
        onRename={menu.rename}
        onShare={menu.share}
        onDelete={menu.delete}
      />
      <ChatRenameAlert
        isOpen={rename.isOpen}
        value={rename.value}
        onChangeValue={rename.setValue}
        isConfirmDisabled={rename.isConfirmDisabled}
        onConfirm={rename.confirm}
        onCancel={rename.cancel}
      />
    </View>
  );
}
