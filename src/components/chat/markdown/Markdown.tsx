// Renders parsed markdown nodes — inline nodes nest in Text for wrapping, block nodes are Views. Each excerpt unit
// (see groupIntoUnits) gets one container, so its highlight is continuous and measurable for the long-press menu.

import { replaceEqualDeep } from "@tanstack/react-query";
import clsx from "clsx";
import React from "react";
import { View, type TextStyle } from "react-native";
import { MacCodeBlock } from "@/components/mac/thread/MacCodeBlock";
import { MacTable } from "@/components/mac/thread/MacTable";
import { CodeBlock } from "@/components/chat/markdown/CodeBlock";
import { ExcerptUnits, type ExcerptUnitsProps, type OnLongPressExcerpt } from "@/components/chat/markdown/ExcerptUnits";
import { Heading } from "@/components/ui/Heading";
import { HStack } from "@/components/ui/HStack";
import { Stack } from "@/components/ui/Stack";
import { Text, type TextProps } from "@/components/ui/Text";
import { componentLayout, nativeText } from "@/lib/design/tokens";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import { grow, useReadingScale } from "@/lib/device/readingScale";
import { type BlockNode, type InlineNode, parseMarkdown } from "@/lib/markdown/parseMarkdown";
import { hasWideOrderedList } from "@/modules/chat/lib/orderedMarkers";
import { TableBlock } from "@/components/chat/markdown/TableBlock";
import { LandingText } from "@/components/chat/markdown/LandingText";
import { NativeMarkdown } from "@/components/chat/markdown/NativeMarkdown";
import { renderInline, renderMath } from "@/components/chat/markdown/renderInline";
import { blockToPlainText } from "@/lib/markdown/toPlainText";
import { isNativeSelectionSupported } from "@/lib/native/NativeSelectableText";

export interface MarkdownProps {
  source: string;
  className?: string;
  testID?: string;
  onLongPressExcerpt?: OnLongPressExcerpt;
  // The view a long-press anchor is measured against, which is the one the excerpt overlay fills. Required, not
  // optional: an anchor measured against nothing lands in the wrong space, which is the bug this whole path fixes.
  anchorSpace: React.RefObject<View | null>;
  // Namespace prepended to unit keys so highlights never collide across messages.
  highlightPrefix?: string;
  // Full key (prefix:unitKey) of the unit to tint while its menu is open.
  activeHighlightKey?: string;
  // Sits inline at the end of the text (the streaming cursor); after the last block when that is not a paragraph.
  trailing?: React.ReactNode;
  // A landed reply: where the native text view exists it draws the text, so the system selection and edit menu work.
  isSelectable?: boolean;
  // A search term: the first block that holds it is drawn through `renderHit` (the hit's wash), the rest as usual.
  hitTerm?: string;
  renderHit?: (children: React.ReactNode) => React.ReactElement;
}

// Headings walk the iOS type ramp (title-2 bold per Apple's Emphasized pairing, then semibold tiers); h6 leans on colour so deep headings read as headings without dwarfing the text.
// The frame sets every heading 4pt below the block gap and 12pt above what follows.
const HEADING_TEXT: Record<1 | 2 | 3 | 4 | 5 | 6, Pick<TextProps, "variant" | "weight" | "tone">> = {
  1: { variant: "title2", weight: "bold" },
  2: { variant: "title3", weight: "semibold" },
  3: { variant: "headline" },
  4: { variant: "callout", weight: "semibold" },
  5: { variant: "subhead", weight: "semibold" },
  6: { variant: "subhead", weight: "semibold", tone: "muted" },
};

const LIST = componentLayout.markdownList;
// Derived from the native marker columns, so the React fallback and the iOS text view indent list text alike.
const LIST_DOT_LEFT = nativeText.styles.bullet.markerWidth - LIST.dotSize - LIST.dotGap;
const LIST_NUMBER_WIDTH = nativeText.styles.ordered.markerWidth - LIST.numberGap;
// A list that reaches "10." takes the native wide column on every item, so the text stays aligned.
const LIST_NUMBER_WIDTH_WIDE = nativeText.styles.orderedWide.markerWidth - LIST.numberGap;
const Code = IS_MAC_BUILD ? MacCodeBlock : CodeBlock;
// Set once per reply, since a loose list parses as one list per item and every item has to share the column.
const WideMarkerContext = React.createContext<boolean>(false);

// The frame stacks blocks 12 apart, lists 4; ExcerptUnits mirrors these margins to balance a highlighted unit.
const BLOCK_GAP = nativeText.blockGap;
const LIST_ITEM_GAP = nativeText.listGap;
const HEADING_TOP = nativeText.headingTop;

// The Mac's headings are off its type ramp, so they take the native text view's sizes.
function headingType(level: 1 | 2 | 3 | 4 | 5 | 6): TextStyle | null {
  if (!IS_MAC_BUILD) return null;
  const { fontSize, lineHeight } = nativeText.styles[`heading${level}`];
  return { fontSize, lineHeight };
}

interface BlockProps {
  children: React.ReactNode;
  className?: string;
}
// A block that is not a Text of its own, with the gap to the next one.
function Block({ children, className }: BlockProps): React.ReactElement {
  const scale = useReadingScale();
  return (
    <View className={className} style={{ marginBottom: grow(BLOCK_GAP, scale) }}>
      {children}
    </View>
  );
}

interface ListItemProps {
  // Null draws the bullet dot; a string is the ordered marker ("2.").
  marker: string | null;
  onLongPress?: () => void;
  item: InlineNode[];
}
// Bullet is a 5pt dot level with the first line, ordered markers sit in a fixed 19pt column, per the frame.
const ListItem = React.memo(function ListItem({
  marker,
  onLongPress,
  item,
}: ListItemProps): React.ReactElement {
  const isWide = React.useContext(WideMarkerContext);
  const scale = useReadingScale();
  return (
    <HStack align="stretch" style={{ gap: grow(marker === null ? LIST.dotGap : LIST.numberGap, scale) }}>
      {marker === null ? (
        <View
          className="rounded-full bg-label-secondary"
          style={{
            width: grow(LIST.dotSize, scale),
            height: grow(LIST.dotSize, scale),
            marginTop: grow(LIST.dotTop, scale),
            marginLeft: grow(LIST_DOT_LEFT, scale),
          }}
        />
      ) : (
        <Text variant="reply" tone="muted" style={{ width: grow(isWide ? LIST_NUMBER_WIDTH_WIDE : LIST_NUMBER_WIDTH, scale) }}>
          {marker}
        </Text>
      )}
      <Text
        suppressHighlighting
        onLongPress={onLongPress}
        variant="reply"
        className="flex-1"
      >
        {item.map(renderInline)}
      </Text>
    </HStack>
  );
});

function ListStack({ children }: BlockProps): React.ReactElement {
  const scale = useReadingScale();
  return <Stack style={{ gap: grow(LIST_ITEM_GAP, scale), marginBottom: grow(BLOCK_GAP, scale) }}>{children}</Stack>;
}

interface QuoteBlockProps {
  children: React.ReactNode;
}
function QuoteBlock({ children }: QuoteBlockProps): React.ReactElement {
  const gap = grow(BLOCK_GAP, useReadingScale());
  return (
    <HStack gap={componentLayout.markdownQuote.gap} align="stretch" style={{ marginBottom: gap }}>
      <View
        className="rounded-full bg-fill-secondary"
        style={{ width: componentLayout.markdownQuote.barWidth }}
      />
      {/* The last paragraph's own gap would hang under the quote, so it is pulled back out. */}
      <View className="flex-1" style={{ marginBottom: -gap }}>
        {children}
      </View>
    </HStack>
  );
}

// Renders a block; onLongPress (a no-arg trigger for this block's unit) is attached to the Text where iOS long-press fires.
function renderBlock(
  node: BlockNode,
  key: number,
  onLongPress?: () => void,
  isQuoted = false,
  trailing?: React.ReactNode,
): React.ReactElement {
  switch (node.type) {
    case "paragraph":
      return (
        <Text
          key={key}
          suppressHighlighting
          onLongPress={onLongPress}
          variant="reply"
          tone={isQuoted ? "muted" : "default"}
          style={{ marginBottom: BLOCK_GAP }}
        >
          {node.children.map(renderInline)}
          {trailing}
        </Text>
      );
    case "heading":
      return (
        <Heading
          key={key}
          suppressHighlighting
          onLongPress={onLongPress}
          {...HEADING_TEXT[node.level]}
          style={{ ...headingType(node.level), marginBottom: BLOCK_GAP, marginTop: HEADING_TOP }}
        >
          {node.children.map(renderInline)}
        </Heading>
      );
    // Both list flavours share one branch: only the marker differs, and both need the same long-press wiring.
    case "list":
    case "orderedList":
      return (
        <ListStack key={key}>
          {node.items.map((item, idx) => (
            <ListItem
              key={idx}
              marker={node.type === "orderedList" ? `${node.start + idx}.` : null}
              onLongPress={onLongPress}
              item={item}
            />
          ))}
        </ListStack>
      );
    case "blockquote":
      return (
        <QuoteBlock key={key}>
          {node.children.map((child, idx) =>
            renderBlock(child, idx, onLongPress, true),
          )}
        </QuoteBlock>
      );
    case "rule":
      return <View key={key} className="my-4 h-px bg-border" />;
    // Display math is centered on its own line, as every math renderer sets it.
    case "math":
      return (
        <Block key={key} className="items-center">
          <Text
            suppressHighlighting
            onLongPress={onLongPress}
            variant="reply"
            className="text-center"
            style={{
              lineHeight: nativeText.styles.math.lineHeight,
              ...(IS_MAC_BUILD ? { fontSize: nativeText.styles.math.fontSize } : {}),
            }}
          >
            {renderMath(node.value)}
          </Text>
        </Block>
      );
    case "code":
      return (
        <Block key={key}>
          <Code {...(node.lang !== undefined ? { lang: node.lang } : {})}>{node.value}</Code>
        </Block>
      );
    case "table":
      if (IS_MAC_BUILD) return <Block key={key}><MacTable headers={node.headers} rows={node.rows} /></Block>;
      return (
        <TableBlock
          key={key}
          headers={node.headers}
          rows={node.rows}
          onLongPress={onLongPress}
        />
      );
    default:
      return <View key={key} />;
  }
}

interface StreamedBlockProps {
  node: BlockNode;
  onLongPress: () => void;
  trailing?: React.ReactNode;
}
// Holds a finished block still while the reply grows under it.
const StreamedBlock = React.memo(function StreamedBlock({ node, onLongPress, trailing }: StreamedBlockProps): React.ReactElement {
  return renderBlock(node, 0, onLongPress, false, trailing);
});

// At module level, as a new function on every render would redraw every unit.
const renderUnitBlock: ExcerptUnitsProps["renderBlock"] = (node, key, onLongPress, trailing) => (
  <StreamedBlock key={key} node={node} onLongPress={onLongPress} trailing={trailing} />
);
const renderUnitItem: ExcerptUnitsProps["renderItem"] = (marker, item, onLongPress) => (
  <ListItem marker={marker} onLongPress={onLongPress} item={item} />
);

// Each step of a stream parses the whole reply again: what reads as before keeps its object, so only the rest is redrawn.
function useBlocks(source: string): BlockNode[] {
  const previousRef = React.useRef<BlockNode[]>([]);
  // Reparsing on every render would run the whole reply through the parser twice per menu open/close.
  return React.useMemo(() => {
    previousRef.current = replaceEqualDeep(previousRef.current, parseMarkdown(source));
    return previousRef.current;
  }, [source]);
}

export function Markdown({
  source,
  className,
  testID,
  onLongPressExcerpt,
  anchorSpace,
  highlightPrefix,
  activeHighlightKey,
  trailing,
  isSelectable = false,
  hitTerm,
  renderHit,
}: MarkdownProps): React.ReactElement {
  const prefix = highlightPrefix ?? "";
  const blocks = useBlocks(source);
  const hitIndex = React.useMemo<number | undefined>(() => {
    const needle = hitTerm?.trim().toLowerCase() ?? "";
    if (needle.length === 0 || renderHit === undefined) return undefined;
    const found = blocks.findIndex((block) => blockToPlainText(block).toLowerCase().includes(needle));
    return found < 0 ? undefined : found;
  }, [blocks, hitTerm, renderHit]);
  const scale = useReadingScale();
  const gap = grow(BLOCK_GAP, scale);
  // The wash holds the block's own gap inside out, so the block keeps its place in the column's rhythm.
  const wrapHit = React.useCallback(
    (element: React.ReactElement, key: number): React.ReactElement => (
      <View key={`hit${key}`} style={{ marginBottom: gap }}>
        {renderHit?.(<View style={{ marginBottom: -gap }}>{element}</View>)}
      </View>
    ),
    [gap, renderHit],
  );
  const isNative =
    isNativeSelectionSupported && (isSelectable || onLongPressExcerpt !== undefined);
  return (
    // The last block's gap would double the reply's own spacing, so it is pulled back out.
    <View className={clsx(className)} style={{ marginBottom: -gap }} testID={testID}>
      <LandingText
        isNative={isNative}
        streamed={
          <>
            {/* A heading that opens the reply has nothing above it to stand clear of, as in the native text. */}
            {IS_MAC_BUILD && blocks[0]?.type === "heading" ? <View style={{ marginTop: -grow(HEADING_TOP, scale) }} /> : null}
            <WideMarkerContext.Provider value={hasWideOrderedList(blocks)}>
              <ExcerptUnits
                blocks={blocks}
                prefix={prefix}
                anchorSpace={anchorSpace}
                onLongPressExcerpt={isNative ? undefined : onLongPressExcerpt}
                activeHighlightKey={activeHighlightKey}
                trailing={trailing}
                hitIndex={hitIndex}
                wrapHit={wrapHit}
                renderBlock={renderUnitBlock}
                renderItem={renderUnitItem}
              />
            </WideMarkerContext.Provider>
            {blocks.length > 0 && blocks[blocks.length - 1].type === "paragraph"
              ? null
              : trailing}
          </>
        }
        renderNative={(onMeasured): React.ReactElement => (
          <NativeMarkdown
            blocks={blocks}
            renderBlock={(node, key): React.ReactElement => renderBlock(node, key)}
            renderQuote={(children, key): React.ReactElement => (
              <QuoteBlock key={key}>{children}</QuoteBlock>
            )}
            onMeasured={onMeasured}
            {...(hitIndex !== undefined ? { hitIndex, wrapHit } : {})}
          />
        )}
      />
    </View>
  );
}
