// "5 sources" under a reply that searched, and the popover of the pages it read, in reading order.

import * as Clipboard from "expo-clipboard";
import React, { useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { openHref } from "@/components/chat/markdown/openHref";
import { MacPopover, useMacPopover } from "@/components/mac/MacPopover";
import { MacPressable } from "@/components/mac/MacPressable";
import { scrollToRow } from "@/components/mac/scrollToRow";
import { movedIndex } from "@/components/mac/thread/movedIndex";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import type { DbMessageSource } from "@/lib/db/types";
import { macThread } from "@/lib/design/tokens/components/macThread";
import { linkCopyFailedToast, linkShareFailedToast } from "@/lib/hooks/systemToasts";
import { useToast } from "@/lib/hooks/useToast";
import { MacControl } from "@/lib/mac/MacControl";
import { shareItems } from "@/lib/mac/shareItems";
import type { MacKey } from "@/lib/mac/MacKeys";
import { domainOf } from "@/modules/chat/lib/sources";

const LIST = macThread.sources;
// What the rows have of the popover, its padding left free above and below them.
const ROWS_HEIGHT = LIST.maxHeight - LIST.pad * 2;
const KEYS: readonly MacKey[] = ["up", "down", "return"];
const LINK_MENU = [
  { id: "open", title: "Open Link" },
  { id: "copy", title: "Copy Link" },
  { id: "share", title: "Share…" },
] as const;

interface SourceRowProps {
  source: DbMessageSource;
  isSelected: boolean;
  onPoint: () => void;
  onOpen: () => void;
}

function SourceRow({ source, isSelected, onPoint, onOpen }: SourceRowProps): React.ReactElement {
  const toast = useToast();
  const { url, title } = source;
  const copy = (): void => {
    Clipboard.setStringAsync(url).catch((err: unknown) => {
      console.warn("MacSources: copy failed", err);
      toast(linkCopyFailedToast(copy));
    });
  };
  const share = (): void => {
    shareItems({ message: url, url }).catch((err: unknown) => {
      console.warn("MacSources: share failed", err);
      toast(linkShareFailedToast(share));
    });
  };
  const run: Record<string, () => void> = { open: onOpen, copy, share };
  return (
    <MacControl
      contextMenu={LINK_MENU}
      onItemPress={(id): void => run[id]?.()}
      onHoverChange={(isHovered): void => (isHovered ? onPoint() : undefined)}
    >
      <MacPressable onPress={onOpen} accessibilityRole="link" accessibilityLabel={`${title}, ${domainOf(url)}`} testID="source-row">
        <Stack
          className={isSelected ? "justify-center bg-mac-hover" : "justify-center"}
          style={{ height: LIST.rowHeight, paddingHorizontal: LIST.rowPad, borderRadius: LIST.rowRadius, gap: LIST.textGap }}
        >
          <Text variant="body" numberOfLines={1}>
            {title}
          </Text>
          <Text variant="subhead" tone="muted" numberOfLines={1}>
            {domainOf(url)}
          </Text>
        </Stack>
      </MacPressable>
    </MacControl>
  );
}

// design: 20-conversation.mac.html#Mac · Conversation · sources
export function MacSources({ sources }: { sources: readonly DbMessageSource[] }): React.ReactElement {
  const toast = useToast();
  const { ref, rect, open, close } = useMacPopover();
  const [selected, setSelected] = useState<number>(-1);
  const scroll = useRef<ScrollView>(null);
  const offset = useRef<number>(0);
  const label = `${sources.length} ${sources.length === 1 ? "source" : "sources"}`;
  const openSource = (index: number): void => {
    const source = sources[index];
    if (source !== undefined) openHref(source.url, toast);
  };
  const move = (key: MacKey): void => {
    const next = movedIndex(selected, key, sources.length);
    setSelected(next);
    const y = next === -1 ? null : scrollToRow(next, LIST.rowHeight, offset.current, ROWS_HEIGHT);
    if (y === null) return;
    offset.current = y;
    scroll.current?.scrollTo({ y, animated: false });
  };
  return (
    <>
      <View ref={ref} collapsable={false}>
        <MacPressable onPress={open} accessibilityLabel={label} testID="reply-sources">
          <Text variant="callout" tone="muted">
            {label}
          </Text>
        </MacPressable>
      </View>
      <MacPopover
        anchor={rect}
        onClose={(): void => {
          close();
          setSelected(-1);
          offset.current = 0;
        }}
        gap={LIST.gap}
        width={LIST.width}
        maxHeight={LIST.maxHeight}
        keys={KEYS}
        onKey={(key): void => {
          if (key === "return") openSource(selected);
          else move(key);
        }}
        testID="sources-popover"
      >
        <ScrollView
          ref={scroll}
          contentContainerStyle={{ padding: LIST.pad }}
          style={{ maxHeight: LIST.maxHeight }}
          onScroll={(event): void => {
            offset.current = event.nativeEvent.contentOffset.y;
          }}
        >
          {sources.map((source, index) => (
            <SourceRow
              key={source.url}
              source={source}
              isSelected={index === selected}
              onPoint={(): void => setSelected(index)}
              onOpen={(): void => openSource(index)}
            />
          ))}
        </ScrollView>
      </MacPopover>
    </>
  );
}
