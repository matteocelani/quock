// The chats drawer's content: title and search, the bucketed list (or its loading, empty, failed and search states) and the profile row. Pure UI: the container feeds it data and actions.

import React, { useCallback, useMemo, useRef, useState } from "react";
import { Keyboard, Modal, ScrollView, Text, View } from "react-native";
import Reanimated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import MessagesSquare from "lucide-react-native/icons/messages-square";
import Search from "lucide-react-native/icons/search";
import SquarePen from "lucide-react-native/icons/square-pen";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import { ChatDrawerProfile } from "@/components/chat/ChatDrawerProfile";
import { ChatDrawerState, ChatListSkeleton } from "@/components/chat/ChatDrawerState";
import { ChatRow, type ChatRowFrame } from "@/components/chat/ChatRow";
import { ChatRowMenu, type ChatRowMenuTarget } from "@/components/chat/ChatRowMenu";
import { ChatSearchRow } from "@/components/chat/ChatSearchRow";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { Pressable } from "@/components/ui/Pressable";
import { SearchInput } from "@/components/ui/SearchInput";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { surfaceLayoutTransition } from "@/lib/design/motion";
import { componentLayout, iconSize, size, strokeWidth } from "@/lib/design/tokens";
import { groupChats, searchChats, type Bucket, type SearchHit } from "@/modules/chat/lib/chatTimestamp";
import type { ChatSummary, MessageSearchHit } from "@/lib/db/types";
import type { ChatId } from "@/lib/types/ids";
import type { SearchHitTarget } from "@/modules/chat/types";

export type ChatHistoryStatus = "loading" | "error" | "ready";

// An opening state, for previews and for restoring a drawer that was left mid-task.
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

function SectionLabel({ label, isFirst }: { label: string; isFirst: boolean }): React.ReactElement {
  const layout = componentLayout.drawer;
  return (
    <Text
      className="font-sans font-semibold text-footnote uppercase text-label-secondary"
      style={{
        paddingHorizontal: layout.sectionInsetX,
        paddingTop: isFirst ? layout.sectionTopFirst : layout.sectionTop,
        paddingBottom: layout.sectionBottom,
        letterSpacing: layout.sectionTracking,
      }}
    >
      {label}
    </Text>
  );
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
  const layout = componentLayout.drawer;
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
  const [keyboardHeight, setKeyboardHeight] = useState<number>(0);
  // Centres the no-results state in the space the keyboard leaves.
  React.useEffect(() => {
    const show = Keyboard.addListener("keyboardWillShow", (e) => setKeyboardHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener("keyboardWillHide", () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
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
      <View
        style={{
          paddingHorizontal: componentLayout.listSection.insetX,
          paddingBottom: layout.headerPadBottom,
          gap: layout.headerGap,
        }}
      >
        <View className="flex-row items-center" style={{ height: size.hitTargetMin, gap: layout.titleGap }}>
          <Text className="flex-1 font-sans font-bold text-title-2 text-foreground" style={{ letterSpacing: layout.titleTracking }}>
            Chats
          </Text>
          <GlassOrb variant="regular" interactive onPress={onNewChat} borderRadius={999} accessibilityLabel="New chat" testID="chats-new">
            <View className="items-center justify-center" style={{ width: size.hitTargetMin, height: size.hitTargetMin }}>
              <SquarePen size={iconSize.xl} color={colors.foreground} strokeWidth={strokeWidth.bold} />
            </View>
          </GlassOrb>
        </View>
        <View className="flex-row items-center" style={{ gap: layout.headerGap }}>
          <View className="flex-1">
            <SearchInput
              value={query}
              onChangeText={handleQueryChange}
              placeholder="Search chats and messages"
              onFocus={(): void => setIsSearchFocused(true)}
              onBlur={(): void => setIsSearchFocused(false)}
              isDisabled={isEmpty}
              autoFocus={initial?.isSearchFocused === true}
              testID="chats-search"
            />
          </View>
          {isSearchMode ? (
            <Pressable onPress={handleCancelSearch} haptic={false} accessibilityLabel="Cancel search" testID="chats-search-cancel">
              <Text className="font-sans text-body text-primary">Cancel</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      {status === "loading" ? (
        <View className="flex-1 overflow-hidden">
          <ChatListSkeleton />
        </View>
      ) : status === "error" ? (
        <ChatDrawerState
          icon={TriangleAlert}
          title="Couldn’t load chats."
          isTitleLarge
          message="They’re still on this iPhone."
          actionTop={4}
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
          gap={16}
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
        <ChatDrawerState
          icon={Search}
          title={`No Results for “${trimmedQuery}”`}
          message="Try a different word or phrase."
          bottomInset={keyboardHeight}
          testID="chats-no-results"
        />
      ) : isSearching ? (
        <ScrollView
          className="flex-1"
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: layout.listBottomPad + keyboardHeight }}
        >
          {results.titles.length > 0 ? <SectionLabel label="Titles" isFirst /> : null}
          {results.titles.map((hit) => (
            <ChatSearchRow key={hit.chat.id} hit={hit} now={now} onTap={handleSelectHit} />
          ))}
          {results.messages.length > 0 ? (
            <SectionLabel label="In Messages" isFirst={results.titles.length === 0} />
          ) : null}
          {results.messages.map((hit) => (
            <ChatSearchRow key={hit.chat.id} hit={hit} now={now} onTap={handleSelectHit} />
          ))}
        </ScrollView>
      ) : (
        <ScrollView
          className="flex-1"
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          {...(initial?.scrollY !== undefined ? { contentOffset: { x: 0, y: initial.scrollY } } : {})}
          // Runs to the very bottom edge and pads past it, so the last row can scroll clear of the blur instead of
          // ending underneath it.
          contentContainerStyle={{ paddingBottom: layout.listBottomPad }}
        >
          <View>
            {/* Flat siblings, not one View per bucket, so a row keeps its key when pinning moves it and can glide there. */}
            {buckets.flatMap((bucket, bucketIndex) => [
              <Reanimated.View key={`bucket-${bucket.label}`} layout={surfaceLayoutTransition}>
                <SectionLabel label={bucket.label} isFirst={bucketIndex === 0} />
              </Reanimated.View>,
              ...bucket.rows.map((chat) => (
                <Reanimated.View key={chat.id} layout={surfaceLayoutTransition}>
                  <ChatRow
                    chat={chat}
                    isCurrent={chat.id === currentChatId}
                    onTap={onSelectChat}
                    onDelete={handleDelete}
                    onLongPress={handleLongPress}
                    onPin={onPin}
                    onSwipeOpen={handleSwipeOpen}
                    {...(initial?.swipe?.chatId === chat.id ? { initialSwipe: initial.swipe.action } : {})}
                  />
                </Reanimated.View>
              )),
            ])}
          </View>
        </ScrollView>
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
      {/* Its own window: an alert is centred on the display and rides above the keyboard, not inside the drawer. */}
      <Modal visible={renamingId !== null} transparent animationType="fade" statusBarTranslucent>
      <View className="flex-1" style={{ marginBottom: keyboardHeight }}>
      <ConfirmDialog
        visible={renamingId !== null}
        title="Rename Chat"
        confirmLabel="Rename"
        confirmDisabled={trimmedRename.length === 0}
        inputValue={renameValue}
        onChangeInput={setRenameValue}
        inputPlaceholder="Chat title"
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
      </Modal>
    </View>
  );
}
