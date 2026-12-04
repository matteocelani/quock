// The chats drawer's content: title and search, the bucketed list (or its loading, empty, failed and search states) and the profile row. Pure UI: the container feeds it data and actions.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Keyboard, Text, View } from "react-native";
import Reanimated, { FadeOut, useAnimatedStyle } from "react-native-reanimated";
import { useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import MessagesSquare from "lucide-react-native/icons/messages-square";
import Search from "lucide-react-native/icons/search";
import SquarePen from "lucide-react-native/icons/square-pen";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import { ChatDrawerHeader } from "@/components/chat/ChatDrawerHeader";
import { ChatDrawerProfile } from "@/components/chat/ChatDrawerProfile";
import { ChatDrawerState, ChatListSkeleton } from "@/components/chat/ChatDrawerState";
import { ChatHistoryList, ChatSearchResults } from "@/components/chat/ChatHistoryList";
import { type ChatRowFrame } from "@/components/chat/ChatRow";
import { ChatRenameAlert } from "@/components/chat/ChatRenameAlert";
import { ChatRowMenu, type ChatRowMenuTarget } from "@/components/chat/ChatRowMenu";
import { Button } from "@/components/ui/Button";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, iconSize, strokeWidth, timings } from "@/lib/design/tokens";
import { groupChats, searchChats, type Bucket, type SearchHit } from "@/modules/chat/lib/chatTimestamp";
import type { ChatSummary, MessageSearchHit } from "@/lib/db/types";
import type { ChatId } from "@/lib/types/ids";
import type { SearchHitTarget } from "@/modules/chat/types";

export type ChatHistoryStatus = "loading" | "error" | "ready";

// Dev only (previews): the state a frame opens in. Removed before the redesign ships.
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
  status: ChatHistoryStatus;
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
  onPin: (id: ChatId, isPinned: boolean) => void;
  onDelete: (id: ChatId) => void;
  onRename: (id: ChatId, title: string) => void;
  onShare: (id: ChatId) => void;
  onRetry: () => void;
  onOpenSettings: () => void;
}

interface MenuTarget {
  chat: ChatSummary;
  frame: ChatRowFrame;
}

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
  onPin,
  onDelete,
  onRename,
  onShare,
  onRetry,
  onOpenSettings,
}: ChatHistoryViewProps): React.ReactElement {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState<string>(initial?.query ?? "");
  const [isSearchFocused, setIsSearchFocused] = useState<boolean>(initial?.isSearchFocused ?? false);
  const [menuTarget, setMenuTarget] = useState<MenuTarget | null>(() => {
    const chat = initial?.menu !== undefined ? chats.find((c) => c.id === initial.menu?.chatId) : undefined;
    return chat !== undefined && initial?.menu !== undefined ? { chat, frame: initial.menu.frame } : null;
  });
  const [renamingId, setRenamingId] = useState<ChatId | null>(initial?.renamingChatId ?? null);
  const [renameValue, setRenameValue] = useState<string>(
    initial?.renamingChatId !== undefined ? (chats.find((c) => c.id === initial.renamingChatId)?.title ?? "") : "",
  );
  // The space the keyboard takes, followed frame by frame: no-results centres in what it leaves.
  const { height: keyboardOffset } = useReanimatedKeyboardAnimation();
  const keyboardPadStyle = useAnimatedStyle(() => ({ paddingBottom: -keyboardOffset.value }));
  // The list fades in over the placeholder once, when the first read lands; later remounts (leaving search) just appear.
  const wasLoadingRef = useRef<boolean>(status === "loading");
  const shouldFadeIn = wasLoadingRef.current && status === "ready";
  useEffect(() => {
    if (status === "loading") wasLoadingRef.current = true;
    else if (status === "ready") wasLoadingRef.current = false;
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
  const now = new Date();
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
  // iOS Mail / Messages pattern — only one row's action rail open at a time.
  const openSwipeableRef = useRef<SwipeableMethods | null>(null);
  const handleSwipeOpen = useCallback((swipeable: SwipeableMethods | null): void => {
    const prev = openSwipeableRef.current;
    if (prev && prev !== swipeable) prev.close();
    openSwipeableRef.current = swipeable;
  }, []);
  // Reset on dialog dismiss; otherwise handleSwipeOpen's equality check short-circuits the next swipe of the same row.
  const clearOpenSwipeable = useCallback((): void => {
    openSwipeableRef.current = null;
  }, []);
  const handleDelete = useCallback(
    (id: ChatId): void => {
      clearOpenSwipeable();
      onDelete(id);
    },
    [clearOpenSwipeable, onDelete],
  );
  const handleLongPress = useCallback((chat: ChatSummary, frame: ChatRowFrame): void => {
    setMenuTarget({ chat, frame });
  }, []);
  const closeMenu = useCallback((): void => {
    setMenuTarget(null);
  }, []);
  const handleCancelSearch = useCallback((): void => {
    setQuery("");
    onQueryChange("");
    setIsSearchFocused(false);
    Keyboard.dismiss();
  }, [onQueryChange]);
  const trimmedRename = renameValue.trim();
  const confirmRename = useCallback((): void => {
    if (renamingId === null || trimmedRename.length === 0) return;
    const id = renamingId;
    setRenamingId(null);
    onRename(id, trimmedRename);
  }, [onRename, renamingId, trimmedRename]);
  const isEmpty = status === "ready" && nonEmpty.length === 0;
  const isSearchMode = isSearchFocused || isSearching;
  const menuProps: ChatRowMenuTarget | null =
    menuTarget !== null
      ? {
          title: menuTarget.chat.title.length > 0 ? menuTarget.chat.title : menuTarget.chat.excerpt,
          isPinned: menuTarget.chat.isPinned,
          frame: menuTarget.frame,
        }
      : null;
  return (
    <View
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
      />
      {status === "loading" ? (
        // Its exit leaves the placeholder where it was while the list fades in over it.
        <Reanimated.View className="flex-1 overflow-hidden" exiting={FadeOut.duration(timings.slow)}>
          <ChatListSkeleton />
        </Reanimated.View>
      ) : status === "error" ? (
        <ChatDrawerState
          icon={TriangleAlert}
          title="Couldn’t load chats."
          isTitleLarge
          message="They’re still on this iPhone."
          actionTop={componentLayout.drawerState.actionTop}
          action={
            <Button variant="secondary" size="md" onPress={onRetry} testID="chats-retry">
              Try Again
            </Button>
          }
          testID="chats-error"
        />
      ) : isEmpty ? (
        <ChatDrawerState
          icon={MessagesSquare}
          message="Chats you start show up here."
          isMessageBody
          gap={componentLayout.drawerState.emptyGap}
          action={
            <Button variant="primary" size="md" onPress={onNewChat} testID="chats-empty-new">
              <View className="flex-row items-center" style={{ gap: 6 }}>
                <SquarePen size={iconSize.md + 1} color={colors.primaryForeground} strokeWidth={strokeWidth.bold} />
                <Text className="font-sans font-semibold text-subhead text-primary-foreground">New Chat</Text>
              </View>
            </Button>
          }
          testID="chats-empty"
        />
      ) : isSearching && !hasResults ? (
        <Reanimated.View className="flex-1" style={keyboardPadStyle}>
          <ChatDrawerState
            icon={Search}
            title={`No Results for “${trimmedQuery}”`}
            message="Try a different word or phrase."
            bottomInset={0}
            testID="chats-no-results"
          />
        </Reanimated.View>
      ) : isSearching ? (
        <ChatSearchResults results={results} now={now} onSelect={handleSelectHit} />
      ) : (
        <ChatHistoryList
          buckets={buckets}
          {...(currentChatId !== undefined ? { currentChatId } : {})}
          shouldFadeIn={shouldFadeIn}
          {...(initial?.scrollY !== undefined ? { initialScrollY: initial.scrollY } : {})}
          {...(initial?.swipe !== undefined ? { initialSwipe: initial.swipe } : {})}
          onTap={onSelectChat}
          onDelete={handleDelete}
          onLongPress={handleLongPress}
          onPin={onPin}
          onSwipeOpen={handleSwipeOpen}
        />
      )}
      {/* Searching hands the foot of the drawer to the keyboard, as in the frames. */}
      {isSearchMode ? null : (
        <ChatDrawerProfile name={userName} avatarUri={userAvatarUri} plan={userPlan} onPress={onOpenSettings} />
      )}
      <ChatRowMenu
        target={menuProps}
        onClose={closeMenu}
        onPin={(): void => {
          if (menuTarget === null) return;
          closeMenu();
          onPin(menuTarget.chat.id, !menuTarget.chat.isPinned);
        }}
        onRename={(): void => {
          if (menuTarget === null) return;
          closeMenu();
          setRenamingId(menuTarget.chat.id);
          setRenameValue(menuTarget.chat.title);
        }}
        onShare={(): void => {
          if (menuTarget === null) return;
          closeMenu();
          onShare(menuTarget.chat.id);
        }}
        onDelete={(): void => {
          if (menuTarget === null) return;
          closeMenu();
          handleDelete(menuTarget.chat.id);
        }}
      />
      <ChatRenameAlert
        isVisible={renamingId !== null}
        value={renameValue}
        onChangeValue={setRenameValue}
        isConfirmDisabled={trimmedRename.length === 0}
        onConfirm={(): void => {
          clearOpenSwipeable();
          confirmRename();
        }}
        onCancel={(): void => {
          clearOpenSwipeable();
          setRenamingId(null);
        }}
      />
    </View>
  );
}
