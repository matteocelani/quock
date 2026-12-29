// Renders parsed markdown nodes — inline nodes nest in Text for wrapping, block nodes are Views. Each excerpt unit
// (see groupIntoUnits) gets one container, so its highlight is continuous and measurable for the long-press menu.

import clsx from "clsx";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import {
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type ViewStyle,
} from "react-native";
import { CodeBlock } from "@/components/chat/markdown/CodeBlock";
import { ExcerptUnits, type OnLongPressExcerpt } from "@/components/chat/markdown/ExcerptUnits";
import { Heading } from "@/components/ui/Heading";
import { HStack } from "@/components/ui/HStack";
import { Link } from "@/components/ui/Link";
import { Stack } from "@/components/ui/Stack";
import { Text, type TextProps } from "@/components/ui/Text";
import { withAlpha } from "@/lib/design/color";
import { componentLayout, nativeText } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { mathToSegments } from "@/lib/markdown/mathText";
import { type BlockNode, type InlineNode, parseMarkdown } from "@/lib/markdown/parseMarkdown";
import { hasWideOrderedList } from "@/modules/chat/lib/orderedMarkers";
import { LandingText } from "@/components/chat/markdown/LandingText";
import { NativeMarkdown } from "@/components/chat/markdown/NativeMarkdown";
import { openHref } from "@/components/chat/markdown/openHref";
import { useToast } from "@/lib/hooks/useToast";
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
interface MarkdownLinkProps {
  href: string;
  children: string;
}
// A component so the fallback renderer can reach the toast: a link that fails to open says so, as on the native path.
function MarkdownLink({ href, children }: MarkdownLinkProps): React.ReactElement {
  const toast = useToast();
  return <Link isInline accessibilityRole="link" onPress={(): void => openHref(href, toast)}>{children}</Link>;
}
// Variables italic, numbers and words upright — the convention every math typesetter follows, done with the font's own
// italic so no glyph is missing on a device.
function renderMath(latex: string): React.ReactElement[] {
  return mathToSegments(latex).map((segment, index) => (
    <Text key={index} className={clsx(segment.isVariable && "italic")}>
      {segment.text}
    </Text>
  ));
}
// Inline `code` stays inside the parent Text flow as a styled Text — using the View-based <Code/> would break wrapping.
function renderInline(node: InlineNode, key: number): React.ReactElement {
  switch (node.type) {
    case "text":
      return <Text key={key}>{node.value}</Text>;
    case "bold":
      return (
        <Text key={key} weight="semibold" className={clsx(node.isItalic && "italic")}>
          {node.value}
        </Text>
      );
    case "italic":
      return (
        <Text key={key} className="italic">
          {node.value}
        </Text>
      );
    case "code":
      return (
        // The frame sets inline code as plain 15pt mono, one step under the 17pt prose, with no chip behind it. Its ink is
        // the paragraph's, so a quote keeps its secondary tint.
        <Text key={key} variant="subhead" isMonospaced>
          {node.value}
        </Text>
      );
    case "math":
      return <Text key={key} weight={node.isBold ? "semibold" : undefined}>{renderMath(node.value)}</Text>;
    case "link":
      return <Text key={key} weight={node.isBold ? "semibold" : undefined} className={clsx(node.isItalic && "italic")}><MarkdownLink href={node.href}>{node.value}</MarkdownLink></Text>;
    default:
      return <Text key={key} />;
  }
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

// A wide table gives each column a readable min width and scrolls sideways; one that already fits fills the width instead.
const TABLE_MIN_COLUMN_WIDTH = 112;
const LIST = componentLayout.markdownList;
// Derived from the native marker columns, so the React fallback and the iOS text view indent list text alike.
const LIST_DOT_LEFT = nativeText.styles.bullet.markerWidth - LIST.dotSize - LIST.dotGap;
const LIST_NUMBER_WIDTH = nativeText.styles.ordered.markerWidth - LIST.numberGap;
// A list that reaches "10." takes the native wide column on every item, so the text stays aligned.
const LIST_NUMBER_WIDTH_WIDE = nativeText.styles.orderedWide.markerWidth - LIST.numberGap;
// Set once per reply, since a loose list parses as one list per item and every item has to share the column.
const WideMarkerContext = React.createContext<boolean>(false);

// The frame stacks blocks 12 apart, lists 4; ExcerptUnits mirrors these margins to balance a highlighted unit.
const BLOCK_GAP = nativeText.blockGap;
const LIST_ITEM_GAP = nativeText.listGap;
const HEADING_TOP = nativeText.headingTop;

interface ListItemProps {
  // Null draws the bullet dot; a string is the ordered marker ("2.").
  marker: string | null;
  onLongPress?: () => void;
  children: React.ReactNode;
}
// Bullet is a 5pt dot level with the first line, ordered markers sit in a fixed 19pt column, per the frame.
function ListItem({
  marker,
  onLongPress,
  children,
}: ListItemProps): React.ReactElement {
  const isWide = React.useContext(WideMarkerContext);
  return (
    <HStack gap={marker === null ? LIST.dotGap : LIST.numberGap} align="stretch">
      {marker === null ? (
        <View
          className="rounded-full bg-label-secondary"
          style={{
            width: LIST.dotSize,
            height: LIST.dotSize,
            marginTop: LIST.dotTop,
            marginLeft: LIST_DOT_LEFT,
          }}
        />
      ) : (
        <Text variant="reply" tone="muted" style={{ width: isWide ? LIST_NUMBER_WIDTH_WIDE : LIST_NUMBER_WIDTH }}>
          {marker}
        </Text>
      )}
      <Text
        suppressHighlighting
        onLongPress={onLongPress}
        variant="reply"
        className="flex-1"
      >
        {children}
      </Text>
    </HStack>
  );
}

interface QuoteBlockProps {
  children: React.ReactNode;
}
function QuoteBlock({ children }: QuoteBlockProps): React.ReactElement {
  return (
    <HStack gap={componentLayout.markdownQuote.gap} align="stretch" style={{ marginBottom: BLOCK_GAP }}>
      <View
        className="rounded-full bg-fill-secondary"
        style={{ width: componentLayout.markdownQuote.barWidth }}
      />
      {/* The last paragraph's own gap would hang under the quote, so it is pulled back out. */}
      <View className="flex-1" style={{ marginBottom: -BLOCK_GAP }}>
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
          style={{ marginBottom: BLOCK_GAP, marginTop: HEADING_TOP }}
        >
          {node.children.map(renderInline)}
        </Heading>
      );
    // Both list flavours share one branch: only the marker differs, and both need the same long-press wiring.
    case "list":
    case "orderedList":
      return (
        <Stack key={key} gap={LIST_ITEM_GAP} style={{ marginBottom: BLOCK_GAP }}>
          {node.items.map((item, idx) => (
            <ListItem
              key={idx}
              marker={node.type === "orderedList" ? `${node.start + idx}.` : null}
              onLongPress={onLongPress}
            >
              {item.map(renderInline)}
            </ListItem>
          ))}
        </Stack>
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
        <View key={key} className="items-center" style={{ marginBottom: BLOCK_GAP }}>
          <Text
            suppressHighlighting
            onLongPress={onLongPress}
            variant="reply"
            className="text-center"
            style={{ lineHeight: nativeText.styles.math.lineHeight }}
          >
            {renderMath(node.value)}
          </Text>
        </View>
      );
    case "code":
      return (
        <View key={key} style={{ marginBottom: BLOCK_GAP }}>
          <CodeBlock {...(node.lang !== undefined ? { lang: node.lang } : {})}>
            {node.value}
          </CodeBlock>
        </View>
      );
    case "table":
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

// Hairline rule between cells, matching the frame's 0.5pt separators.
function divider(color: string, edge: "left" | "top"): ViewStyle {
  return edge === "left"
    ? { borderLeftWidth: componentLayout.markdownTable.rule, borderLeftColor: color }
    : { borderTopWidth: componentLayout.markdownTable.rule, borderTopColor: color };
}

interface TableBlockProps {
  headers: InlineNode[][];
  rows: InlineNode[][][];
  onLongPress?: () => void;
}
// Measures the row width: columns fill it when the table fits, else fall back to a min width and the whole table scrolls sideways so cells never crush to one glyph per line.
function TableBlock({
  headers,
  rows,
  onLongPress,
}: TableBlockProps): React.ReactElement {
  const colors = useThemeColors();
  const [available, setAvailable] = React.useState(0);
  const columnCount = headers.length;
  const columnWidth =
    available > 0
      ? Math.max(TABLE_MIN_COLUMN_WIDTH, available / columnCount)
      : TABLE_MIN_COLUMN_WIDTH;
  const isScrollable = available > 0 && columnWidth * columnCount > available;
  const onLayout = (event: LayoutChangeEvent): void => {
    setAvailable(event.nativeEvent.layout.width);
  };
  const cell = componentLayout.markdownTable;
  return (
    <View style={{ marginBottom: BLOCK_GAP }} onLayout={onLayout}>
      {/* The rounded frame stays put at the column's width; the rows scroll sideways inside it, under a fade. */}
      <View
        className="overflow-hidden"
        style={{
          borderRadius: cell.radius,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.separator,
        }}
      >
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View>
          {/* Header band uses the faint large-area fill (iOS quaternarySystemFill) so it reads as structure, not a control. An excerpt highlight sits on the unit behind it, so a tinted table shows the band slightly darker than its rows — the kit's structure wins over a uniform wash. */}
          <View className="flex-row bg-fill-quaternary">
            {headers.map((head, ci) => (
              <View
                key={ci}
                style={[{ width: columnWidth, paddingHorizontal: cell.padX, paddingVertical: cell.padY }, ci > 0 && divider(colors.separator, "left")]}
              >
                <Text
                  suppressHighlighting
                  onLongPress={onLongPress}
                  variant="subhead"
                  weight="semibold"
                >
                  {head.map(renderInline)}
                </Text>
              </View>
            ))}
          </View>
          {rows.map((row, ri) => (
            <View
              key={ri}
              className="flex-row"
              style={ri > 0 ? divider(colors.separator, "top") : undefined}
            >
              {row.map((body, ci) => (
                <View
                  key={ci}
                  style={[{ width: columnWidth, paddingHorizontal: cell.padX, paddingVertical: cell.padY }, ci > 0 && divider(colors.separator, "left")]}
                >
                  <Text
                    suppressHighlighting
                    onLongPress={onLongPress}
                    variant="subhead"
                  >
                    {body.map(renderInline)}
                  </Text>
                </View>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
      {isScrollable ? (
        <View pointerEvents="none" className="absolute inset-y-0 right-0" style={{ width: cell.fadeWidth }}>
          <LinearGradient
            colors={[withAlpha(colors.background, 0), colors.background]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
        </View>
      ) : null}
      </View>
    </View>
  );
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
  // Reparsing on every render would run the whole reply through the parser twice per menu open/close.
  const blocks = React.useMemo(() => parseMarkdown(source), [source]);
  const hitIndex = React.useMemo<number | undefined>(() => {
    const needle = hitTerm?.trim().toLowerCase() ?? "";
    if (needle.length === 0 || renderHit === undefined) return undefined;
    const found = blocks.findIndex((block) => blockToPlainText(block).toLowerCase().includes(needle));
    return found < 0 ? undefined : found;
  }, [blocks, hitTerm, renderHit]);
  // The wash holds the block's own gap inside out, so the block keeps its place in the column's rhythm.
  const wrapHit = (element: React.ReactElement, key: number): React.ReactElement => (
    <View key={`hit${key}`} style={{ marginBottom: BLOCK_GAP }}>
      {renderHit?.(<View style={{ marginBottom: -BLOCK_GAP }}>{element}</View>)}
    </View>
  );
  const isNative =
    isNativeSelectionSupported && (isSelectable || onLongPressExcerpt !== undefined);
  return (
    // The last block's gap would double the reply's own spacing, so it is pulled back out.
    <View className={clsx(className)} style={{ marginBottom: -BLOCK_GAP }} testID={testID}>
      <LandingText
        isNative={isNative}
        streamed={
          <>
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
                renderBlock={(node, key, onLongPress, tail): React.ReactElement => renderBlock(node, key, onLongPress, false, tail)}
                renderItem={(marker, item, onLongPress): React.ReactElement => (
                  <ListItem marker={marker} onLongPress={onLongPress}>
                    {item.map(renderInline)}
                  </ListItem>
                )}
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
