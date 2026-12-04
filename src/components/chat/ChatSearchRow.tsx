// A search result in the chats drawer: a title hit (match in semibold) or a message hit (title over the matching line), date trailing.

import React from "react";
import { Text, View } from "react-native";
import { ChatRowBody } from "@/components/chat/ChatRow";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { componentLayout } from "@/lib/design/tokens";
import { formatSearchDate, type SearchHit } from "@/modules/chat/lib/chatTimestamp";

export interface ChatSearchRowProps {
  hit: SearchHit;
  now: Date;
  onTap: (hit: SearchHit) => void;
}

const LAYOUT = componentLayout.drawer;

export function ChatSearchRow({ hit, now, onTap }: ChatSearchRowProps): React.ReactElement {
  const { chat, title, snippet } = hit;
  const label = chat.title.length > 0 ? chat.title : chat.excerpt;
  const date = formatSearchDate(chat.updatedAt, now);
  // At accessibility sizes the date moves under the title, as Mail stacks it, so the title keeps the width.
  const isLargeText = useIsLargeText();
  const snippetText = snippet !== null ? `${snippet.before}${snippet.match}${snippet.after}` : null;
  return (
    <View style={{ marginHorizontal: LAYOUT.rowInset }}>
      <ChatRowBody
        onPress={(): void => onTap(hit)}
        accessibilityLabel={snippetText !== null ? `${label}, ${date}, ${snippetText}` : `${label}, ${date}`}
        padY={snippet !== null ? LAYOUT.searchRowPadY : 0}
        testID={`chat-search-${chat.id}`}
      >
        <View style={{ gap: LAYOUT.searchLineGap }}>
          <View
            className={isLargeText ? undefined : "flex-row items-center"}
            style={{ gap: isLargeText ? LAYOUT.searchLineGap : snippet !== null ? LAYOUT.searchDateGap : LAYOUT.rowGap }}
          >
            <Text className={isLargeText ? "font-sans text-body text-foreground" : "flex-1 font-sans text-body text-foreground"} numberOfLines={1}>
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
      </ChatRowBody>
    </View>
  );
}
