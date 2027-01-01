// The window's sidebar: search, Models, the chats, and a line about Ollama only when it needs attention. The system draws
// the panel under it, so nothing here has a background.

import { FlashList, type FlashListRef } from "@shopify/flash-list";
import clsx from "clsx";
import Cpu from "lucide-react-native/icons/cpu";
import Search from "lucide-react-native/icons/search";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { useDownloadMark } from "@/components/mac/models/useDownloadMark";
import { MacField } from "@/components/mac/MacField";
import { MacOllamaStatus } from "@/components/mac/MacOllamaStatus";
import { MacSidebarChatRow, type ChatRowCommand } from "@/components/mac/MacSidebarChatRow";
import { MacRenameRow, MacSidebarRow } from "@/components/mac/MacSidebarRow";
import { historyItems, resultItems, rowAfterDelete, stepItem, titleRowIndex, type SidebarItem } from "@/components/mac/sidebarItems";
import { Icon } from "@/components/ui/Icon";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import type { TextFieldHandle } from "@/components/ui/TextField";
import { macSidebar, macWindow } from "@/lib/design/tokens/components/mac";
import { useShellStore } from "@/lib/stores/shell.store";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";
import { MacControl } from "@/lib/mac/MacControl";
import { MacKeys, type MacKey, type MacKeysHandle } from "@/lib/mac/MacKeys";
import type { MacMenuItem } from "@/lib/mac/types";
import type { ChatSummary } from "@/lib/db/types";
import type { ChatId } from "@/lib/types/ids";
import { useChatActions } from "@/modules/chat/hooks/useChatActions";
import { useChats } from "@/modules/chat/hooks/useChats";
import { useListMessageHits } from "@/modules/chat/hooks/useListMessageHits";
import { groupChats, searchChats, type SearchHit } from "@/modules/chat/lib/chatTimestamp";
import type { SearchHitTarget } from "@/modules/chat/types";
import { useDevice } from "@/lib/device/DeviceProvider";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const KEEP_NOTHING_IN_PLACE = { disabled: true } as const;
const LIST_KEYS: readonly MacKey[] = ["up", "down", "return", "delete", "right", "escape"];
const SEARCH_KEYS: readonly MacKey[] = ["down", "escape"];
const EMPTY_MENU: readonly MacMenuItem[] = [{ id: "newChat", title: "New Chat" }];
const SEARCH = macSidebar.search;
// MacKeys and MacControl are native views, which take no classes.
const FILL = { flex: 1 } as const;

export interface MacSidebarProps {
  currentChatId: ChatId | null;
  isModelsOpen: boolean;
  // `isQuiet` opens the chat and leaves the keyboard in the list.
  onOpenChat: (chatId: ChatId, options: { hit?: SearchHitTarget; isQuiet?: boolean }) => void;
  onOpenModels: () => void;
  onNewChat: () => void;
  // `openNext` opens the row that takes the place of the open chat's; without it the window picks one.
  onDeleteChat: (chatId: ChatId, openNext?: () => void) => void;
}

function isBlank(chat: ChatSummary): boolean {
  return chat.title.trim().length === 0 && chat.excerpt.trim().length === 0;
}

// design: 10-window.mac.html#Mac · Home · empty
export function MacSidebar({
  currentChatId,
  isModelsOpen,
  onOpenChat,
  onOpenModels,
  onNewChat,
  onDeleteChat,
}: MacSidebarProps): React.ReactElement {
  const colors = useThemeColors();
  const { sidebar } = useDevice();
  const { data: allChats, isSuccess } = useChats();
  const actions = useChatActions();
  const [query, setQuery] = useState<string>("");
  const term = query.trim();
  const { data: messageHits } = useListMessageHits(term);
  const downloadMark = useDownloadMark();
  const items = useMemo<SidebarItem[]>(() => {
    const chats = (allChats ?? []).filter((chat) => !isBlank(chat));
    if (term.length === 0) return historyItems(groupChats(chats));
    return resultItems(searchChats(chats, term, messageHits ?? []));
  }, [allChats, messageHits, term]);
  const renamingId = useMacWindowStore((s) => s.renamingId);
  const setRenaming = useMacWindowStore((s) => s.setRenaming);
  const focusComposer = useMacWindowStore((s) => s.focusComposer);
  const setSidebarFocus = useMacWindowStore((s) => s.setSidebarFocus);
  const listRef = useRef<MacKeysHandle>(null);
  const flashRef = useRef<FlashListRef<SidebarItem>>(null);
  const searchRef = useRef<TextFieldHandle>(null);
  const [isListFocused, setListFocused] = useState<boolean>(false);
  // The row the keyboard rests on; the open chat's own while nobody moves.
  const [cursor, setCursor] = useState<string | null>(null);
  const openTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => (): void => clearTimeout(openTimer.current), []);
  const renameIndex = renamingId === null ? -1 : titleRowIndex(items, renamingId);
  const renameKey = items[renameIndex]?.key ?? null;
  const scrollToRow = useCallback((index: number): void => {
    flashRef.current?.scrollToIndex({ index, viewPosition: 0.5, animated: false })?.catch((err: unknown) => {
      console.warn("MacSidebar: the list did not scroll to a row", err);
    });
  }, []);
  useEffect(() => {
    if (renamingId === null || !isSuccess) return;
    if (renameIndex === -1) {
      // A search hides the chat's own row, the one its title is edited in.
      if (query.length > 0) setQuery("");
      else setRenaming(null);
      return;
    }
    const list = flashRef.current;
    if (list?.getLayout(renameIndex) === undefined) return;
    const { startIndex, endIndex } = list.computeVisibleIndices();
    if (renameIndex < startIndex || renameIndex > endIndex) scrollToRow(renameIndex);
  }, [isSuccess, query, renameIndex, renamingId, scrollToRow, setRenaming]);
  const searchSignal = useShellStore((s) => s.chatSearchFocusSignal);
  useEffect(() => {
    if (searchSignal > 0) searchRef.current?.focus();
  }, [searchSignal]);
  const openItem = useCallback(
    (chat: ChatSummary, hit: SearchHit | null, isQuiet: boolean): void => {
      const messageId = hit?.messageId ?? null;
      onOpenChat(chat.id, { isQuiet, ...(messageId !== null ? { hit: { messageId, query: term } } : {}) });
    },
    [onOpenChat, term],
  );
  const handlePress = useCallback(
    (chat: ChatSummary, hit: SearchHit | null): void => {
      clearTimeout(openTimer.current);
      setCursor(null);
      // A second click on the open chat's title renames it, as in the Finder.
      if (hit === null && chat.id === currentChatId && !isModelsOpen) setRenaming(chat.id);
      else openItem(chat, hit, false);
    },
    [currentChatId, isModelsOpen, openItem, setRenaming],
  );
  const handleCommand = useCallback(
    (chat: ChatSummary, command: ChatRowCommand): void => {
      if (command === "togglePin") actions.setPinned(chat.id, !chat.isPinned);
      else if (command === "rename") setRenaming(chat.id);
      else if (command === "share") actions.share(chat.id);
      else onDeleteChat(chat.id);
    },
    [actions, onDeleteChat, setRenaming],
  );
  const currentKey = currentChatId === null || isModelsOpen ? null : `chat-${currentChatId}`;
  const selectedKey = cursor ?? items.find((item) => item.kind === "chat" && item.chat.id === currentChatId && !isModelsOpen)?.key ?? currentKey;
  const moveTo = (item: SidebarItem | null): void => {
    if (item === null || item.kind !== "chat") return;
    setCursor(item.key);
    scrollToRow(items.indexOf(item));
    clearTimeout(openTimer.current);
    // Only once the key rests: running down the list must not open every chat on the way.
    openTimer.current = setTimeout(() => openItem(item.chat, item.hit, true), macWindow.selectRestMs);
  };
  const handleListKey = (key: MacKey): void => {
    if (key === "up" || key === "down") {
      moveTo(stepItem(items, selectedKey, key === "down" ? 1 : -1));
      return;
    }
    if (key === "right" || key === "escape") {
      focusComposer();
      return;
    }
    const selected = items.find((item) => item.key === selectedKey);
    if (selected === undefined || selected.kind !== "chat") return;
    if (key === "return" && term.length > 0) {
      clearTimeout(openTimer.current);
      openItem(selected.chat, selected.hit, false);
      focusComposer();
    } else if (key === "return") setRenaming(selected.chat.id);
    else if (key === "delete") {
      clearTimeout(openTimer.current);
      const next = rowAfterDelete(items, selected.key);
      if (next === null || selected.chat.id !== currentChatId || isModelsOpen) {
        onDeleteChat(selected.chat.id);
        moveTo(next);
        return;
      }
      // The open page goes with its chat, so the next one opens at once and only once.
      setCursor(next.key);
      scrollToRow(items.indexOf(next));
      onDeleteChat(selected.chat.id, () => openItem(next.chat, next.hit, true));
    }
  };
  const openFirst = (): void => {
    const first = stepItem(items, null, 1);
    if (term.length > 0 && first?.kind === "chat") openItem(first.chat, first.hit, false);
  };
  const handleSearchKey = (key: MacKey): void => {
    if (key === "down") {
      listRef.current?.focus();
      moveTo(stepItem(items, null, 1));
    } else if (query.length > 0) setQuery("");
    else focusComposer();
  };
  const noteListFocus = (isFocused: boolean): void => {
    setListFocused(isFocused);
    setSidebarFocus(isFocused ? "list" : null);
    if (isFocused) return;
    clearTimeout(openTimer.current);
    setCursor(null);
  };
  const hasRows = items.length > 0;
  const isOver = sidebar.mode === "overlay";
  const emptyStyle = {
    paddingHorizontal: macSidebar.emptyPad,
    paddingBottom: macSidebar.emptyLift,
    gap: macSidebar.emptyGap,
  };
  return (
    <View
      // AppKit's own panel lies under the page, so over the page this one has to be solid.
      className={clsx("absolute overflow-hidden", isOver && "bg-mac-sidebar")}
      style={{
        left: sidebar.inset,
        top: sidebar.inset,
        bottom: sidebar.inset,
        width: sidebar.width,
        borderRadius: sidebar.inset === 0 ? 0 : macWindow.panelRadius,
        ...(isOver ? { boxShadow: macSidebar.overShadow } : {}),
      }}
      testID="mac-sidebar"
    >
      <MacKeys
        keys={SEARCH_KEYS}
        onKey={handleSearchKey}
        style={{ marginTop: SEARCH.top, marginHorizontal: SEARCH.side, marginBottom: SEARCH.bottom }}
      >
        <MacField
          ref={searchRef}
          value={query}
          onChangeText={setQuery}
          placeholder="Search"
          icon={Search}
          hasClear
          onSubmit={openFirst}
          onFocusChange={(isFocused): void => setSidebarFocus(isFocused ? "search" : null)}
          accessibilityLabel="Search chats"
          testID="sidebar-search"
        />
      </MacKeys>
      <MacSidebarRow
        title="Models"
        icon={Cpu}
        isSelected={isModelsOpen}
        onPress={onOpenModels}
        {...downloadMark}
        testID="sidebar-models"
      />
      <MacKeys
        ref={listRef}
        keys={renameKey === null ? LIST_KEYS : []}
        onKey={handleListKey}
        isFocusable
        onFocusChange={noteListFocus}
        style={FILL}
      >
        <MacControl contextMenu={EMPTY_MENU} onItemPress={onNewChat} style={FILL}>
          {hasRows ? (
            <FlashList
              ref={flashRef}
              data={items}
              keyExtractor={(item): string => item.key}
              getItemType={(item): string => (item.kind === "chat" && item.hit?.snippet != null ? "message" : item.kind)}
              extraData={[selectedKey, isListFocused, renameKey]}
              contentContainerStyle={{ paddingBottom: macSidebar.listBottom }}
              // A chat pinned above the others has to show, not slide in past the top.
              maintainVisibleContentPosition={KEEP_NOTHING_IN_PLACE}
              renderItem={({ item }): React.ReactElement =>
                item.kind === "label" ? (
                  <View
                    style={{
                      paddingTop: macSidebar.section.padTop,
                      paddingHorizontal: macSidebar.section.padX,
                      paddingBottom: macSidebar.section.padBottom,
                    }}
                  >
                    <Text variant="subhead" weight="semibold" tone="muted" accessibilityRole="header">
                      {item.label}
                    </Text>
                  </View>
                ) : item.key === renameKey ? (
                  <MacRenameRow
                    key={item.key}
                    title={item.chat.title}
                    onSave={(title): void => {
                      actions.rename(item.chat.id, title);
                      setRenaming(null);
                    }}
                    onCancel={(): void => setRenaming(null)}
                  />
                ) : (
                  <MacSidebarChatRow
                    chat={item.chat}
                    hit={item.hit}
                    isSelected={item.key === selectedKey}
                    isListFocused={isListFocused}
                    onOpen={handlePress}
                    onCommand={handleCommand}
                  />
                )
              }
            />
          ) : isSuccess ? (
            <Stack
              align="center"
              className="flex-1 justify-center"
              style={emptyStyle}
            >
              {/* design: 40-sidebar.mac.html#Mac · Sidebar · no results */}
              {term.length > 0 ? (
                <>
                  <Icon icon={Search} size={macSidebar.emptyGlyph} color={colors.labelTertiary} />
                  <Text variant="headline" className="text-center">{`No Results for “${term}”`}</Text>
                </>
              ) : (
                // design: 40-sidebar.mac.html#Mac · Sidebar · empty
                <Text tone="muted" className="text-center">
                  Chats you start show up here.
                </Text>
              )}
            </Stack>
          ) : null}
        </MacControl>
      </MacKeys>
      <MacOllamaStatus />
    </View>
  );
}
