// Markdown drawn through the native selectable text view: text blocks share one UITextView per run, so the system's
// own selection, handles, edit menu (with Deep Dive and Search the Web) and link menu all work in the reply.

import React, { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import {
  DEEP_DIVE_ACTION_ID,
  selectionMenuItems,
  useSelectionActions,
  WEB_SEARCH_ACTION_ID,
} from "@/components/chat/SelectionActionsContext";
import { ReplyMenuContext } from "@/components/chat/ReplyMenuContext";
import { HoldOpeningContext } from "@/components/chat/useThreadOpening";
import { openHref } from "@/components/chat/markdown/openHref";
import type { BlockNode } from "@/lib/markdown/parseMarkdown";
import { hasWideOrderedList } from "@/modules/chat/lib/orderedMarkers";
import {
  buildPayload,
  type SelectableBlock,
  segmentBlocks,
} from "@/lib/markdown/selectableDoc";
import { nativeText } from "@/lib/design/tokens";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import { grow, useReadingScale } from "@/lib/device/readingScale";
import { linkShareFailedToast } from "@/lib/hooks/systemToasts";
import { useToast } from "@/lib/hooks/useToast";
import { shareItems } from "@/lib/mac/shareItems";
import { NativeSelectableText } from "@/lib/native/NativeSelectableText";
import type { ToastOptions } from "@/lib/stores/toast.store";
import { useThemeColors } from "@/lib/theme/ThemeContext";

function shareHref(href: string, toast: (options: ToastOptions) => void): void {
  shareItems({ url: href, message: href }).catch((error: unknown) => {
    console.warn("NativeMarkdown: failed to share link", href, error);
    toast(linkShareFailedToast(() => shareHref(href, toast)));
  });
}

interface SelectableSegmentProps {
  blocks: SelectableBlock[];
  // Under a code block or a table: TextKit gives no space over its own first line.
  isUnderBlock?: boolean;
  // Its first height has come back.
  onMeasured?: () => void;
}

function SelectableSegment({ blocks, isUnderBlock = false, onMeasured }: SelectableSegmentProps): React.ReactElement | null {
  const colors = useThemeColors();
  const selection = useSelectionActions();
  const replyMenu = useContext(ReplyMenuContext);
  const scale = useReadingScale();
  const toast = useToast();
  const [height, setHeight] = useState<number>(0);
  const canWebSearch = selection?.canWebSearch ?? false;
  const hasActions = selection !== null;
  const isDisabled = selection?.isDisabled ?? false;
  const payload = useMemo(
    () =>
      buildPayload({
        blocks,
        colors: {
          label: colors.foreground,
          secondary: colors.labelSecondary,
          link: colors.primary,
        },
        actions: hasActions ? selectionMenuItems(canWebSearch, isDisabled) : [],
        ...(replyMenu !== null ? { emptyActions: replyMenu.items } : {}),
        scale,
      }),
    [blocks, canWebSearch, colors.foreground, colors.labelSecondary, colors.primary, hasActions, isDisabled, replyMenu, scale],
  );
  const isMeasured = height > 0;
  useEffect(() => {
    if (isMeasured) onMeasured?.();
  }, [isMeasured, onMeasured]);
  const holdOpening = useContext(HoldOpeningContext);
  useLayoutEffect(() => (isMeasured ? undefined : holdOpening?.()), [holdOpening, isMeasured]);
  const onDeepDive = selection?.onDeepDive;
  const onWebSearch = selection?.onWebSearch;
  const handleMenuAction = useCallback(
    (event: { nativeEvent: { id: string; text: string } }): void => {
      const { id, text } = event.nativeEvent;
      if (text.length === 0) {
        replyMenu?.onItemPress(id);
        return;
      }
      if (id === DEEP_DIVE_ACTION_ID) onDeepDive?.(text);
      else if (id === WEB_SEARCH_ACTION_ID) onWebSearch?.(text);
    },
    [onDeepDive, onWebSearch, replyMenu],
  );
  if (NativeSelectableText === null) return null;
  return (
    <NativeSelectableText
      payload={payload}
      // Hidden until measured: a view with no height would paint its text over the next block.
      style={{
        height: Math.max(height, 1),
        opacity: height > 0 ? 1 : 0,
        marginBottom: grow(nativeText.blockGap, scale),
        // The Mac sets a heading that opens the reply at its very top, streamed and landed alike.
        marginTop: blocks[0]?.style.startsWith("heading") === true && (!IS_MAC_BUILD || isUnderBlock) ? grow(nativeText.headingTop, scale) : 0,
      }}
      onMenuAction={handleMenuAction}
      onLinkPress={(event): void => openHref(event.nativeEvent.href, toast)}
      onLinkShare={(event): void => shareHref(event.nativeEvent.href, toast)}
      onContentSize={(event): void => setHeight(event.nativeEvent.height)}
    />
  );
}

export interface NativeMarkdownProps {
  blocks: BlockNode[];
  // The old renderer's block drawing, for what the text view cannot do: code, tables, rules.
  renderBlock: (node: BlockNode, key: number) => React.ReactElement;
  renderQuote: (children: React.ReactNode, key: number) => React.ReactElement;
  // A top-level block drawn on its own and passed through `wrapHit` (the paragraph a search hit opened on).
  hitIndex?: number;
  wrapHit?: (element: React.ReactElement, key: number) => React.ReactElement;
  // Every text view knows its height, so the whole takes the room it will keep.
  onMeasured?: () => void;
}

// The text views a reply is split into, those inside its quotes too.
function countTextSegments(blocks: BlockNode[], isQuoted: boolean, hitIndex: number | undefined, isWideOrdered: boolean): number {
  return segmentBlocks(blocks, isQuoted, hitIndex, isWideOrdered).reduce((count, segment) => {
    if (segment.kind === "text") return count + 1;
    if (segment.node.type !== "blockquote") return count;
    return count + countTextSegments(segment.node.children, true, undefined, isWideOrdered);
  }, 0);
}

// A quote nests its own segments, drawn in the quiet style behind the quote bar.
function renderSegments(
  blocks: BlockNode[],
  props: NativeMarkdownProps,
  isQuoted: boolean,
  isWideOrdered: boolean,
): React.ReactElement[] {
  const hitIndex = isQuoted ? undefined : props.hitIndex;
  const wrap = (element: React.ReactElement, index: number): React.ReactElement =>
    index === hitIndex && props.wrapHit !== undefined ? props.wrapHit(element, index) : element;
  const segments = segmentBlocks(blocks, isQuoted, hitIndex, isWideOrdered);
  return segments.map((segment) => {
    if (segment.kind === "text") {
      return wrap(
        <SelectableSegment
          key={`t${segment.start}`}
          blocks={segment.blocks}
          isUnderBlock={segment.start > 0}
          {...(props.onMeasured !== undefined ? { onMeasured: props.onMeasured } : {})}
        />,
        segment.start,
      );
    }
    if (segment.node.type === "blockquote") {
      return wrap(
        props.renderQuote(
          renderSegments(segment.node.children, props, true, isWideOrdered),
          segment.index,
        ),
        segment.index,
      );
    }
    return wrap(props.renderBlock(segment.node, segment.index), segment.index);
  });
}

export function NativeMarkdown(props: NativeMarkdownProps): React.ReactElement {
  const isWideOrdered = hasWideOrderedList(props.blocks);
  const { blocks, hitIndex, onMeasured } = props;
  const textCount = useMemo(() => countTextSegments(blocks, false, hitIndex, isWideOrdered), [blocks, hitIndex, isWideOrdered]);
  const measuredCountRef = useRef<number>(0);
  const textCountRef = useRef<number>(textCount);
  textCountRef.current = textCount;
  const handleMeasured = useCallback((): void => {
    measuredCountRef.current += 1;
    if (measuredCountRef.current >= textCountRef.current) onMeasured?.();
  }, [onMeasured]);
  // Nothing left to wait for: a reply that is all code or tables, or one whose text just became fewer views.
  useEffect(() => {
    if (measuredCountRef.current >= textCount) onMeasured?.();
  }, [onMeasured, textCount]);
  const segments = renderSegments(blocks, { ...props, onMeasured: handleMeasured }, false, isWideOrdered);
  return <View>{segments}</View>;
}
