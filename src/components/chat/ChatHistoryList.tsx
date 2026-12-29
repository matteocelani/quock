// The chats drawer's two lists: the history bucketed by day (Pinned, Today, …) and the search results (Titles, In
// Messages). Both share the drawer's uppercase section label.

import React from "react";
import { ScrollView, View } from "react-native";
import Reanimated, { FadeIn } from "react-native-reanimated";
import { type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import { ChatRow, type ChatRowFrame } from "@/components/chat/ChatRow";
import { ChatSearchRow } from "@/components/chat/ChatSearchRow";
import { useGrowingRows } from "@/components/chat/useGrowingRows";
import { DrawerScroll } from "@/components/layout/Drawer";
import { Label } from "@/components/ui/Label";
import { surfaceLayoutTransition } from "@/lib/design/motion";
import { componentLayout, timings } from "@/lib/design/tokens";
import { useIsSidebarShown } from "@/lib/stores/shell.store";
import { firstRows, type Bucket, type SearchHit, type SearchResults } from "@/modules/chat/lib/chatTimestamp";
import type { ChatSummary } from "@/lib/db/types";
import type { ChatId } from "@/lib/types/ids";

const LAYOUT = componentLayout.drawer;

interface ChatSectionLabelProps {
  label: string;
  isFirst: boolean;
}

// Section's label at the drawer's own inset: 22pt lines it up with the rows' text, the first group sits closer to the search.
function ChatSectionLabel({ label, isFirst }: ChatSectionLabelProps): React.ReactElement {
  return (
    <View
      style={{
        paddingHorizontal: LAYOUT.sectionInsetX,
        paddingTop: isFirst ? LAYOUT.sectionTopFirst : LAYOUT.sectionTop,
        paddingBottom: LAYOUT.sectionBottom,
      }}
    >
      <Label isHeader>{label}</Label>
    </View>
  );
}

export interface ChatHistoryListProps {
  buckets: Bucket[];
  currentChatId?: ChatId;
  // True when the list replaces the loading placeholder: it fades in over it rather than cutting.
  shouldFadeIn: boolean;
  // Dev previews: start scrolled, or with one row's swipe already open.
  initialScrollY?: number;
  initialSwipe?: { chatId: ChatId; action: "pin" | "delete" };
  onTap: (id: ChatId) => void;
  onDelete: (id: ChatId) => void;
  onLongPress: (chat: ChatSummary, frame: ChatRowFrame) => void;
  onPin: (id: ChatId, isPinned: boolean) => void;
  onSwipeOpen: (swipeable: SwipeableMethods | null) => void;
}

// design: 40-chats.html#Chats · branch at top
// design: 40-chats.html#Chats · scrolled long
export function ChatHistoryList({
  buckets,
  currentChatId,
  shouldFadeIn,
  initialScrollY,
  initialSwipe,
  onTap,
  onDelete,
  onLongPress,
  onPin,
  onSwipeOpen,
}: ChatHistoryListProps): React.ReactElement {
  const rowCount = buckets.reduce((sum, bucket) => sum + bucket.rows.length, 0);
  // Not FlashList: its recycled cells would lose the glide of a pinned row and carry an open swipe to another chat.
  const { rowLimit, scrollProps } = useGrowingRows(rowCount, initialScrollY);
  return (
    <Reanimated.View className="flex-1" {...(shouldFadeIn ? { entering: FadeIn.duration(timings.slow) } : {})}>
      <DrawerScroll>
        <ScrollView
          className="flex-1"
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          {...(initialScrollY !== undefined ? { contentOffset: { x: 0, y: initialScrollY } } : {})}
          // Runs to the very bottom edge and pads past it, so the last row can scroll clear of the profile row's hairline.
          contentContainerStyle={{ paddingBottom: LAYOUT.listBottomPad }}
          {...scrollProps}
        >
          <View>
            {/* Flat siblings, not one View per bucket, so a row keeps its key when pinning moves it and can glide there. */}
            {firstRows(buckets, rowLimit).flatMap((bucket, bucketIndex) => [
              <Reanimated.View key={`bucket-${bucket.label}`} layout={surfaceLayoutTransition}>
                <ChatSectionLabel label={bucket.label} isFirst={bucketIndex === 0} />
              </Reanimated.View>,
              ...bucket.rows.map((chat) => (
                <Reanimated.View key={chat.id} layout={surfaceLayoutTransition}>
                  <ChatRow
                    chat={chat}
                    isCurrent={chat.id === currentChatId}
                    onTap={onTap}
                    onDelete={onDelete}
                    onLongPress={onLongPress}
                    onPin={onPin}
                    onSwipeOpen={onSwipeOpen}
                    {...(initialSwipe?.chatId === chat.id ? { initialSwipe: initialSwipe.action } : {})}
                  />
                </Reanimated.View>
              )),
            ])}
          </View>
        </ScrollView>
      </DrawerScroll>
    </Reanimated.View>
  );
}

export interface ChatSearchResultsProps {
  results: SearchResults;
  onSelect: (hit: SearchHit) => void;
}

// Title matches first, then "In Messages"; the ScrollView keeps its last rows clear of the keyboard by itself.
// design: 40-chats.html#Chats · search results
export function ChatSearchResults({ results, onSelect }: ChatSearchResultsProps): React.ReactElement {
  // Results outlive a closed drawer: rendering when it comes back is what keeps "Today" true on a later day.
  useIsSidebarShown();
  const now = new Date();
  const { rowLimit, scrollProps } = useGrowingRows(results.titles.length + results.messages.length);
  const titles = results.titles.slice(0, rowLimit);
  const messages = results.messages.slice(0, rowLimit - titles.length);
  return (
    <DrawerScroll>
      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingBottom: LAYOUT.listBottomPad }}
        {...scrollProps}
      >
        {titles.length > 0 ? <ChatSectionLabel label="Titles" isFirst /> : null}
        {titles.map((hit) => (
          <ChatSearchRow key={hit.chat.id} hit={hit} now={now} onPress={onSelect} />
        ))}
        {messages.length > 0 ? (
          <ChatSectionLabel label="In Messages" isFirst={titles.length === 0} />
        ) : null}
        {messages.map((hit) => (
          <ChatSearchRow key={hit.chat.id} hit={hit} now={now} onPress={onSelect} />
        ))}
      </ScrollView>
    </DrawerScroll>
  );
}
