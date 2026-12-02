// The chat list, as the drawer's panel: search + bucketed ChatRow list with swipe rename/delete. Same content the
// history sheet used to hold, minus the sheet — it now lives behind the screen instead of over it.

import clsx from "clsx";
import React, { useCallback, useMemo, useRef, useState } from "react";
import { Keyboard, ScrollView, Share, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Reanimated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import MessagesSquare from "lucide-react-native/icons/messages-square";
import Search from "lucide-react-native/icons/search";
import SquarePen from "lucide-react-native/icons/square-pen";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import { ChatDrawerState, ChatListSkeleton } from "@/components/chat/ChatDrawerState";
import { ChatRow, type ChatRowFrame } from "@/components/chat/ChatRow";
import { ChatRowMenu } from "@/components/chat/ChatRowMenu";
import { ChatSearchRow } from "@/components/chat/ChatSearchRow";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { SearchInput } from "@/components/ui/SearchInput";
import { Avatar } from "@/components/ui/Avatar";
import { Pressable } from "@/components/ui/Pressable";
import { useDb } from "@/lib/contexts/DbContext";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { surfaceLayoutTransition } from "@/lib/design/motion";
import { componentLayout, iconSize, size, strokeWidth } from "@/lib/design/tokens";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { useUIStore } from "@/lib/stores/ui.store";
import { useChats } from "@/modules/chat/hooks/useChats";
import { useDeleteChatWithUndo } from "@/modules/chat/hooks/useDeleteChatWithUndo";
import { useRenameChat } from "@/modules/chat/hooks/useRenameChat";
import { useUpdateChatPinned } from "@/modules/chat/hooks/useUpdateChatPinned";
import { useToast } from "@/lib/hooks/useToast";
import {
  groupChats,
  searchChats,
  type Bucket,
} from "@/modules/chat/lib/chatTimestamp";
import type { ChatSummary } from "@/lib/db/types";
import type { ChatId } from "@/lib/types/ids";

interface MenuTarget {
  chat: ChatSummary;
  // Row top relative to the panel, and its height.
  top: number;
  height: number;
}

export interface ChatHistoryPanelProps {
  // Drives the empty-draft sweep only; the panel itself is always mounted behind the screen.
  isOpen: boolean;
  onClose: () => void;
  onSelectChat: (chatId: ChatId) => void;
  onNewChat: () => void;
  // Excluded from `deleteEmpty()` so the currently-open empty chat is not removed under the Composer's feet.
  currentChatId?: ChatId;
}

function SectionLabel({ label, isFirst }: { label: string; isFirst: boolean }): React.ReactElement {
  return (
    <Text
      // Below the kit's Body-17-semibold section header on purpose: chat titles are 17 themselves, so a
      // header at that size matches its content and the page flattens. 16pt inset shared with the rows.
      className={clsx(
        "font-sans font-semibold text-footnote uppercase text-label-secondary mb-1",
        isFirst ? "mt-4.5" : "mt-6",
      )}
      style={{ paddingLeft: componentLayout.listSection.insetX }}
    >
      {label}
    </Text>
  );
}

export function ChatHistoryPanel({
  isOpen,
  onClose,
  onSelectChat,
  onNewChat,
  currentChatId,
}: ChatHistoryPanelProps): React.ReactElement {
  const chatsQuery = useChats();
  const deleteWithUndo = useDeleteChatWithUndo();
  const renameChat = useRenameChat();
  const updateChatPinned = useUpdateChatPinned();
  const toast = useToast();
  const { user } = useAuth();
  const openAccount = useUIStore((s) => s.openAccount);
  const db = useDb();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const panelHeight = useWindowDimensions().height;
  const [query, setQuery] = useState<string>("");
  const [renamingId, setRenamingId] = useState<ChatId | null>(null);
  const [renameValue, setRenameValue] = useState<string>("");
  const [isSearchFocused, setIsSearchFocused] = useState<boolean>(false);
  const [menuTarget, setMenuTarget] = useState<MenuTarget | null>(null);
  const [keyboardHeight, setKeyboardHeight] = useState<number>(0);
  const panelRef = useRef<View>(null);
  // Centres the no-results state in the space the keyboard leaves.
  React.useEffect(() => {
    const show = Keyboard.addListener("keyboardWillShow", (e) => setKeyboardHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener("keyboardWillHide", () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  // Sweep empty drafts on each open since /c creates a row on every new-chat tap.
  React.useEffect(() => {
    if (!isOpen) return;
    void db.chats
      .deleteEmpty(currentChatId)
      .then((removed) => {
        if (removed > 0) void chatsQuery.refetch();
      })
      .catch((err: unknown) => {
        console.warn("ChatHistoryPanel: deleteEmpty failed", err);
      });
  }, [isOpen, db.chats, chatsQuery, currentChatId]);
  // Defense-in-depth: skip rows with empty title AND excerpt even before deleteEmpty runs.
  const nonEmpty = useMemo<ChatSummary[]>(
    () => (chatsQuery.data ?? []).filter((c) => c.title.trim().length > 0 || c.excerpt.trim().length > 0),
    [chatsQuery.data],
  );
  const trimmedQuery = query.trim();
  const isSearching = trimmedQuery.length > 0;
  const buckets = useMemo<Bucket[]>(() => groupChats(nonEmpty), [nonEmpty]);
  const results = useMemo(() => searchChats(nonEmpty, trimmedQuery), [nonEmpty, trimmedQuery]);
  const hasResults = results.titles.length + results.messages.length > 0;
  const now = new Date();
  const handleSelect = useCallback(
    (id: ChatId): void => {
      onSelectChat(id);
      onClose();
    },
    [onSelectChat, onClose],
  );
  // iOS Mail / Messages pattern — only one row's action rail open at a time.
  const openSwipeableRef = useRef<SwipeableMethods | null>(null);
  const handleSwipeOpen = useCallback(
    (swipeable: SwipeableMethods | null): void => {
      const prev = openSwipeableRef.current;
      if (prev && prev !== swipeable) {
        prev.close();
      }
      openSwipeableRef.current = swipeable;
    },
    [],
  );
  // Reset on dialog dismiss; otherwise handleSwipeOpen's equality check short-circuits the next swipe of the same row.
  const clearOpenSwipeable = useCallback((): void => {
    openSwipeableRef.current = null;
  }, []);
  const handleDelete = useCallback(
    (id: ChatId): void => {
      clearOpenSwipeable();
      deleteWithUndo(id);
    },
    [clearOpenSwipeable, deleteWithUndo],
  );
  const handleNew = useCallback((): void => {
    // Delegate creation to the `/c` route so exactly one chat row is created per tap.
    onNewChat();
    onClose();
  }, [onNewChat, onClose]);
  // No toast on success: the row moving to or from Pinned is the confirmation.
  const handlePin = useCallback(
    (id: ChatId, isPinned: boolean): void => {
      updateChatPinned.mutate(
        { id, isPinned },
        {
          onError: (err: Error) => {
            console.warn("ChatHistoryPanel: failed to update pin", err);
            toast({
              title: isPinned ? "Couldn't pin the chat." : "Couldn't unpin the chat.",
              description: "Quock couldn't save the change on this iPhone.",
              tone: "error",
              action: {
                label: "Try Again",
                onPress: (): void => updateChatPinned.mutate({ id, isPinned }),
              },
            });
          },
        },
      );
    },
    [toast, updateChatPinned],
  );
  const handleLongPress = useCallback((chat: ChatSummary, frame: ChatRowFrame): void => {
    panelRef.current?.measureInWindow((_x, panelY) => {
      setMenuTarget({ chat, top: frame.y - panelY, height: frame.height });
    });
  }, []);
  const closeMenu = useCallback((): void => {
    setMenuTarget(null);
  }, []);
  const handleShare = useCallback(
    (id: ChatId): void => {
      db.messages
        .listByChat(id)
        .then((rows) => {
          const transcript = rows
            .filter((m) => (m.role === "user" || m.role === "assistant") && m.content.length > 0)
            .map((m) => `${m.role === "user" ? "You" : "Quock"}: ${m.content}`)
            .join("\n\n");
          if (transcript.length === 0) {
            toast({ title: "Nothing to share yet", tone: "info" });
            return;
          }
          return Share.share({ message: transcript });
        })
        .catch((err: unknown) => {
          console.warn("ChatHistoryPanel: share failed", err);
        });
    },
    [db.messages, toast],
  );
  const handleCancelSearch = useCallback((): void => {
    setQuery("");
    setIsSearchFocused(false);
    Keyboard.dismiss();
  }, []);
  const handleRename = useCallback((id: ChatId, currentTitle: string): void => {
    setRenamingId(id);
    setRenameValue(currentTitle);
  }, []);
  const isLoading = chatsQuery.isLoading;
  const isError = chatsQuery.isError && chatsQuery.data === undefined;
  const isEmpty = !isLoading && !isError && nonEmpty.length === 0;
  const trimmedRename = renameValue.trim();
  const confirmRenameNow = useCallback((): void => {
    if (renamingId === null || trimmedRename.length === 0) return;
    const id = renamingId;
    setRenamingId(null);
    renameChat.mutate(
      { id, title: trimmedRename },
      {
        onError: (err: Error) => {
          console.warn("ChatHistoryPanel: failed to rename", err);
          toast({
            title: "Couldn't rename the chat.",
            description: "Quock couldn't save the change on this iPhone.",
            tone: "error",
            action: {
              label: "Try Again",
              onPress: (): void => renameChat.mutate({ id, title: trimmedRename }),
            },
          });
        },
      },
    );
  }, [renameChat, renamingId, toast, trimmedRename]);
  return (
    <View
      ref={panelRef}
      className="flex-1"
      // Starts below the floating orbs, not under them: they stay anchored while this page slides in, so the same inset
      // the message list uses to clear them applies here — otherwise the title and the search field sit beneath glass.
      style={{ paddingTop: insets.top + componentLayout.floatingHeader.topGap }}
    >
      <View
        className="flex-row items-center"
        // Title row and search share the list's 16pt side inset.
        style={{
          height: size.hitTargetMin,
          paddingHorizontal: componentLayout.listSection.insetX,
          gap: componentLayout.drawer.titleGap,
        }}
      >
        <Text className="flex-1 font-sans font-bold text-title-2 text-foreground">Chats</Text>
        <GlassOrb variant="regular" interactive onPress={handleNew} borderRadius={999} accessibilityLabel="New chat" testID="chats-new">
          <View className="items-center justify-center" style={{ width: size.hitTargetMin, height: size.hitTargetMin }}>
            <SquarePen size={iconSize.xl} color={colors.foreground} strokeWidth={strokeWidth.regular} />
          </View>
        </GlassOrb>
      </View>
      <View
        className="flex-row items-center pt-3 pb-2"
        style={{ paddingHorizontal: componentLayout.listSection.insetX, gap: componentLayout.drawer.titleGap + 2 }}
      >
        <View className="flex-1">
          <SearchInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search chats and messages"
            onFocus={(): void => setIsSearchFocused(true)}
            onBlur={(): void => setIsSearchFocused(false)}
            isDisabled={isEmpty}
            testID="chats-search"
          />
        </View>
        {isSearchFocused || isSearching ? (
          <Pressable onPress={handleCancelSearch} haptic={false} accessibilityLabel="Cancel search" testID="chats-search-cancel">
            <Text className="font-sans text-body text-primary">Cancel</Text>
          </Pressable>
        ) : null}
      </View>
      {isLoading ? (
        <View className="flex-1 overflow-hidden">
          <ChatListSkeleton />
        </View>
      ) : isError ? (
        <ChatDrawerState
          icon={TriangleAlert}
          title="Couldn’t load chats."
          isTitleLarge
          message="They’re still on this iPhone."
          action={
            <Button variant="secondary" size="md" onPress={(): void => void chatsQuery.refetch()} testID="chats-retry">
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
          action={
            <Button variant="primary" size="md" onPress={handleNew} testID="chats-empty-new">
              <View className="flex-row items-center" style={{ gap: 6 }}>
                <SquarePen size={iconSize.md} color={colors.primaryForeground} strokeWidth={strokeWidth.regular} />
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
          contentContainerStyle={{ paddingBottom: componentLayout.drawer.listBottomPad + keyboardHeight }}
        >
          {results.titles.length > 0 ? <SectionLabel label="Titles" isFirst /> : null}
          {results.titles.map((hit) => (
            <ChatSearchRow key={hit.chat.id} hit={hit} now={now} onTap={handleSelect} />
          ))}
          {results.messages.length > 0 ? (
            <SectionLabel label="In Messages" isFirst={results.titles.length === 0} />
          ) : null}
          {results.messages.map((hit) => (
            <ChatSearchRow key={hit.chat.id} hit={hit} now={now} onTap={handleSelect} />
          ))}
        </ScrollView>
      ) : (
        <ScrollView
          className="flex-1"
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          // Runs to the very bottom edge and pads past it, so the last row can scroll clear of the blur instead of
          // ending underneath it.
          contentContainerStyle={{ paddingBottom: componentLayout.drawer.listBottomPad }}
        >
          <View>
            {/* Flat siblings, not one View per bucket, so a row keeps its key when pinning moves it and can glide there. */}
            {buckets.flatMap((bucket, bucketIndex) => [
              <Reanimated.View
                key={`bucket-${bucket.label}`}
                layout={surfaceLayoutTransition}
              >
                <SectionLabel label={bucket.label} isFirst={bucketIndex === 0} />
              </Reanimated.View>,
              ...bucket.rows.map((chat) => (
                <Reanimated.View key={chat.id} layout={surfaceLayoutTransition}>
                  <ChatRow
                    chat={chat}
                    isCurrent={chat.id === currentChatId}
                    onTap={handleSelect}
                    onDelete={handleDelete}
                    onLongPress={handleLongPress}
                    onPin={handlePin}
                    onSwipeOpen={handleSwipeOpen}
                  />
                </Reanimated.View>
              )),
            ])}
          </View>
        </ScrollView>
      )}
      <Pressable
        onPress={openAccount}
        accessibilityLabel="Settings"
        testID="chats-profile"
        style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator }}
      >
        {/* The row lives inside: Pressable wraps its children, so a gap or padding on it would not reach them. */}
        <View
          className="flex-row items-center"
          style={{
            paddingHorizontal: componentLayout.listSection.insetX,
            paddingTop: componentLayout.drawer.profilePadY,
            paddingBottom: Math.max(insets.bottom, componentLayout.drawer.profilePadY),
            gap: componentLayout.drawer.profileGap,
          }}
        >
          <Avatar size={size.avatarDefault} uri={user?.avatarurl} name={user?.name} />
          <View className="flex-1">
            <Text className="font-sans font-semibold text-headline text-foreground" numberOfLines={1}>
              {user?.name ?? "Account"}
            </Text>
            <Text className="font-sans text-subhead text-label-secondary">Settings</Text>
          </View>
          <ChevronRight size={iconSize.xl} color={colors.labelTertiary} strokeWidth={strokeWidth.regular} />
        </View>
      </Pressable>
      {menuTarget !== null ? (
        <ChatRowMenu
          isPinned={menuTarget.chat.isPinned}
          anchor={{ top: menuTarget.top, height: menuTarget.height }}
          containerHeight={panelHeight}
          onClose={closeMenu}
          onPin={(): void => {
            closeMenu();
            handlePin(menuTarget.chat.id, !menuTarget.chat.isPinned);
          }}
          onRename={(): void => {
            closeMenu();
            handleRename(menuTarget.chat.id, menuTarget.chat.title);
          }}
          onShare={(): void => {
            closeMenu();
            handleShare(menuTarget.chat.id);
          }}
          onDelete={(): void => {
            closeMenu();
            handleDelete(menuTarget.chat.id);
          }}
        />
      ) : null}
      <ConfirmDialog
        visible={renamingId !== null}
        title="Rename chat"
        confirmLabel="Rename"
        confirmDisabled={trimmedRename.length === 0}
        inputValue={renameValue}
        onChangeInput={setRenameValue}
        inputPlaceholder="Chat title"
        onConfirm={(): void => {
          clearOpenSwipeable();
          confirmRenameNow();
        }}
        onCancel={(): void => {
          clearOpenSwipeable();
          setRenamingId(null);
        }}
      />
    </View>
  );
}
