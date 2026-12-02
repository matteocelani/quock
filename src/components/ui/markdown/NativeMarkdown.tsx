// Markdown drawn through the native selectable text view: text blocks share one UITextView per run, so the system's
// own selection, handles, edit menu (with Deep Dive and Search the Web) and link menu all work in the reply.

import * as WebBrowser from "expo-web-browser";
import React, { useCallback, useMemo, useState } from "react";
import { Linking, Share, View } from "react-native";
import {
  DEEP_DIVE_ACTION_ID,
  selectionMenuItems,
  useOptionalSelectionActions,
  WEB_SEARCH_ACTION_ID,
} from "@/components/global/SelectionActionsContext";
import { devPreviewSelection } from "@/components/global/previewSelection";
import type { BlockNode } from "@/components/ui/markdown/parseMarkdown";
import {
  buildPayload,
  type SelectableBlock,
  segmentBlocks,
} from "@/components/ui/markdown/selectableDoc";
import { nativeText } from "@/lib/design/tokens";
import { NativeSelectableText } from "@/lib/native/NativeSelectableText";
import { useThemeColors } from "@/lib/theme/ThemeContext";

// A tap on a link opens the page in the in-app browser, as the design says; anything else goes to the system.
function openHref(href: string): void {
  const isWeb = /^https?:\/\//i.test(href);
  const opened = isWeb ? WebBrowser.openBrowserAsync(href) : Linking.openURL(href);
  Promise.resolve(opened).catch((error: unknown) => {
    console.warn("NativeMarkdown: failed to open link", href, error);
  });
}

function shareHref(href: string): void {
  Share.share({ url: href, message: href }).catch((error: unknown) => {
    console.warn("NativeMarkdown: failed to share link", href, error);
  });
}

interface SelectableSegmentProps {
  blocks: SelectableBlock[];
  previewSelection?: [number, number];
}

function SelectableSegment({
  blocks,
  previewSelection,
}: SelectableSegmentProps): React.ReactElement | null {
  const colors = useThemeColors();
  const selection = useOptionalSelectionActions();
  const [height, setHeight] = useState<number>(0);
  const canWebSearch = selection?.canWebSearch ?? false;
  const hasActions = selection !== null;
  const isDisabled = selection?.isDisabled ?? false;
  const payload = useMemo(
    () =>
      buildPayload({
        blocks,
        colors: {
          label: colors.label,
          secondary: colors.labelSecondary,
          link: colors.primary,
        },
        actions: hasActions ? selectionMenuItems(canWebSearch, isDisabled) : [],
      }),
    [blocks, canWebSearch, colors.label, colors.labelSecondary, colors.primary, hasActions, isDisabled],
  );
  const onDeepDive = selection?.onDeepDive;
  const onWebSearch = selection?.onWebSearch;
  const handleMenuAction = useCallback(
    (event: { nativeEvent: { id: string; text: string } }): void => {
      const { id, text } = event.nativeEvent;
      if (text.length === 0) return;
      if (id === DEEP_DIVE_ACTION_ID) onDeepDive?.(text);
      else if (id === WEB_SEARCH_ACTION_ID) onWebSearch?.(text);
    },
    [onDeepDive, onWebSearch],
  );
  if (NativeSelectableText === null) return null;
  return (
    <NativeSelectableText
      payload={payload}
      {...(previewSelection !== undefined ? { previewSelection } : {})}
      // Hidden until measured: a view with no height would paint its text over the next block.
      style={{
        height: Math.max(height, 1),
        opacity: height > 0 ? 1 : 0,
        marginBottom: nativeText.blockGap,
      }}
      onMenuAction={handleMenuAction}
      onLinkPress={(event): void => openHref(event.nativeEvent.href)}
      onLinkShare={(event): void => shareHref(event.nativeEvent.href)}
      onContentSize={(event): void => setHeight(event.nativeEvent.height)}
    />
  );
}

export interface NativeMarkdownProps {
  blocks: BlockNode[];
  // The old renderer's block drawing, for what the text view cannot do: code, tables, rules.
  renderBlock: (node: BlockNode, key: number) => React.ReactElement;
  renderQuote: (children: React.ReactNode, key: number) => React.ReactElement;
  previewSelection?: [number, number];
  // A top-level block drawn on its own and passed through `wrapHit` (the paragraph a search hit opened on).
  hitIndex?: number;
  wrapHit?: (element: React.ReactElement, key: number) => React.ReactElement;
}

// A quote nests its own segments, drawn in the quiet style behind the quote bar.
function renderSegments(
  blocks: BlockNode[],
  props: NativeMarkdownProps,
  isQuoted: boolean,
): React.ReactElement[] {
  const preview = props.previewSelection ?? devPreviewSelection.current;
  const hitIndex = isQuoted ? undefined : props.hitIndex;
  const wrap = (element: React.ReactElement, index: number): React.ReactElement =>
    index === hitIndex && props.wrapHit !== undefined ? props.wrapHit(element, index) : element;
  return segmentBlocks(blocks, isQuoted, hitIndex).map((segment) => {
    if (segment.kind === "text") {
      return wrap(
        <SelectableSegment
          key={`t${segment.start}`}
          blocks={segment.blocks}
          {...(preview !== null && !isQuoted && segment.start === 0
            ? { previewSelection: preview }
            : {})}
        />,
        segment.start,
      );
    }
    if (segment.node.type === "blockquote") {
      return wrap(
        props.renderQuote(renderSegments(segment.node.children, props, true), segment.index),
        segment.index,
      );
    }
    return wrap(props.renderBlock(segment.node, segment.index), segment.index);
  });
}

export function NativeMarkdown(props: NativeMarkdownProps): React.ReactElement {
  return <View>{renderSegments(props.blocks, props, false)}</View>;
}
