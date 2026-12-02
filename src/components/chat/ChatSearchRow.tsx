// A search result in the chats drawer: a title hit (match in semibold) or a message hit (title over the matching line), date trailing.

import React from "react";
import { Text, View } from "react-native";
import { Pressable } from "@/components/ui/Pressable";
import { componentLayout } from "@/lib/design/tokens";
import { formatSearchDate, type SearchHit } from "@/modules/chat/lib/chatTimestamp";

export interface ChatSearchRowProps {
  hit: SearchHit;
  now: Date;
  onTap: (hit: SearchHit) => void;
}

// Air above and below a two-line message result, so it keeps the 44pt rhythm of the list.
const MESSAGE_ROW_PAD_Y = 9;

export function ChatSearchRow({ hit, now, onTap }: ChatSearchRowProps): React.ReactElement {
  const { chat, title, snippet } = hit;
  const label = chat.title.length > 0 ? chat.title : chat.excerpt;
  const date = formatSearchDate(chat.updatedAt, now);
  return (
    <View style={{ marginHorizontal: componentLayout.drawer.rowInset, borderRadius: componentLayout.drawer.rowRadius }}>
      <Pressable onPress={(): void => onTap(hit)} accessibilityLabel={label} testID={`chat-search-${chat.id}`}>
        {/* Padding lives on this inner row: Pressable wraps its children, so it would not reach them. */}
        <View
          className="justify-center"
          style={{
            minHeight: componentLayout.drawer.rowMinHeight,
            paddingHorizontal: componentLayout.drawer.rowPadX,
            paddingVertical: snippet !== null ? MESSAGE_ROW_PAD_Y : 0,
            gap: 2,
          }}
        >
          <View className="flex-row items-center" style={{ gap: snippet !== null ? 8 : 10 }}>
            <Text className="flex-1 font-sans text-body text-foreground" numberOfLines={1}>
              {title !== null ? (
                <>
                  {title.before}
                  <Text className="font-semibold">{title.match}</Text>
                  {title.after}
                </>
              ) : (
                label
              )}
            </Text>
            <Text className="font-sans text-footnote text-label-secondary">{date}</Text>
          </View>
          {snippet !== null ? (
            <Text className="font-sans text-subhead text-label-secondary" numberOfLines={1}>
              {snippet.before}
              <Text className="font-semibold text-foreground">{snippet.match}</Text>
              {snippet.after}
            </Text>
          ) : null}
        </View>
      </Pressable>
    </View>
  );
}
