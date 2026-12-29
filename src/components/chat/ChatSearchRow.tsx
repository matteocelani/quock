// A search result in the chats drawer: a title hit (match in semibold) or a message hit (title over the matching line), date trailing.

import React from "react";
import { Row } from "@/components/patterns/Row";
import { HStack } from "@/components/ui/HStack";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import { useTextScale } from "@/lib/device/textScale";
import { componentLayout } from "@/lib/design/tokens";
import type { SearchHit } from "@/modules/chat/lib/chatTimestamp";

export interface ChatSearchRowProps {
  hit: SearchHit;
  date: string;
  onPress: (hit: SearchHit) => void;
}

const LAYOUT = componentLayout.drawer;

// Memoized: a list drawn a few rows at a time leaves the results already on screen alone.
export const ChatSearchRow = React.memo(function ChatSearchRow({ hit, date, onPress }: ChatSearchRowProps): React.ReactElement {
  const { chat, title, snippet } = hit;
  const label = chat.title.length > 0 ? chat.title : chat.excerpt;
  // At accessibility sizes the date moves under the title, as Mail stacks it, so the title keeps the width.
  const { isLarge: isLargeText } = useTextScale();
  const Line = isLargeText ? Stack : HStack;
  const snippetText = snippet !== null ? `${snippet.before}${snippet.match}${snippet.after}` : null;
  return (
    <Row
      preset="drawer"
      onPress={(): void => onPress(hit)}
      accessibilityLabel={snippetText !== null ? `${label}, ${date}, ${snippetText}` : `${label}, ${date}`}
      lines={snippet !== null ? 2 : 1}
      testID={`chat-search-${chat.id}`}
    >
      <Stack gap={LAYOUT.searchLineGap}>
        <Line gap={isLargeText ? LAYOUT.searchLineGap : snippet !== null ? LAYOUT.searchDateGap : LAYOUT.rowGap}>
          <Text className={isLargeText ? undefined : "flex-1"} numberOfLines={1}>
            {title !== null ? (
              <>
                {title.before}
                <Text weight="semibold">{title.match}</Text>
                {title.after}
              </>
            ) : (
              label
            )}
          </Text>
          <Text variant="footnote" tone="muted">{date}</Text>
        </Line>
        {snippet !== null ? (
          <Text variant="subhead" tone="muted" numberOfLines={1}>
            {snippet.before}
            <Text weight="semibold" tone="default">{snippet.match}</Text>
            {snippet.after}
          </Text>
        ) : null}
      </Stack>
    </Row>
  );
});
