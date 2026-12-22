// Renders parsed markdown nodes — inline nodes nest in Text for wrapping, block nodes are Views. Each excerpt unit
// (see groupIntoUnits) gets one container, so its highlight is continuous and measurable for the long-press menu.

import clsx from "clsx";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import {
  Linking,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type ViewStyle,
} from "react-native";
import { CodeBlock } from "@/components/chat/markdown/CodeBlock";
import { Heading } from "@/components/ui/Heading";
import { HStack } from "@/components/ui/HStack";
import { Link } from "@/components/ui/Link";
import { Text, type TextProps } from "@/components/ui/Text";
import { withAlpha } from "@/lib/design/color";
import { componentLayout, nativeText } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { anchorRelativeTo } from "@/lib/geometry/anchorRect";
import { mathToSegments } from "@/lib/markdown/mathText";
import type { AnchorRect } from "@/lib/types/geometry";
import { type BlockNode, type InlineNode, parseMarkdown } from "@/lib/markdown/parseMarkdown";
import { groupIntoUnits } from "@/lib/markdown/groupIntoUnits";
import { hasWideOrderedList } from "@/modules/chat/lib/orderedMarkers";
import { NativeMarkdown } from "@/components/chat/markdown/NativeMarkdown";
import { blockToPlainText } from "@/lib/markdown/toPlainText";
import { isNativeSelectionSupported } from "@/lib/native/NativeSelectableText";

// Hands the unit's message-scoped key and its on-screen bounds; the text is resolved from the reply when acted on.
type OnLongPressExcerpt = (key: string, anchor: AnchorRect) => void;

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
// Opens a markdown link externally; a rejected promise (bad scheme / no handler) is logged, never thrown, so a malformed LLM link can't crash the row.
function openLink(href: string): void {
  Linking.openURL(href).catch((error: unknown) => {
    console.warn("Markdown: failed to open link", href, error);
  });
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
        <Text key={key} weight="semibold">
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
      return <Text key={key}>{renderMath(node.value)}</Text>;
    case "link":
      return (
        <Link key={key} isInline accessibilityRole="link" onPress={(): void => openLink(node.href)}>
          {node.value}
        </Link>
      );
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
const LIST_DOT_SIZE = 5;
const LIST_DOT_TOP = 10;
const LIST_DOT_GAP = 10;
const LIST_NUMBER_GAP = 6;
// Derived from the native marker columns, so the React fallback and the iOS text view indent list text alike.
const LIST_DOT_LEFT = nativeText.styles.bullet.markerWidth - LIST_DOT_SIZE - LIST_DOT_GAP;
const LIST_NUMBER_WIDTH = nativeText.styles.ordered.markerWidth - LIST_NUMBER_GAP;
// A list that reaches "10." takes the native wide column on every item, so the text stays aligned.
const LIST_NUMBER_WIDTH_WIDE = nativeText.styles.orderedWide.markerWidth - LIST_NUMBER_GAP;
// Set once per reply, since a loose list parses as one list per item and every item has to share the column.
const WideMarkerContext = React.createContext<boolean>(false);

// A unit's measured box swallows its children's vertical margins, so it reads bottom-heavy when highlighted. These
// mirror the block margins below so the box can be balanced. The frame stacks blocks 12 apart, lists 4.
const BLOCK_GAP = nativeText.blockGap;
const LIST_ITEM_GAP = nativeText.listGap;
const HEADING_TOP = nativeText.headingTop;
const BLOCK_MARGIN_TOP: Partial<Record<BlockNode["type"], number>> = {
  heading: HEADING_TOP,
  rule: 14,
};
const BLOCK_MARGIN_BOTTOM: Partial<Record<BlockNode["type"], number>> = {
  paragraph: BLOCK_GAP,
  heading: BLOCK_GAP,
  math: BLOCK_GAP,
  list: BLOCK_GAP,
  orderedList: BLOCK_GAP,
  blockquote: BLOCK_GAP,
  code: BLOCK_GAP,
  table: BLOCK_GAP,
  rule: 14,
};

function marginBottomOf(block: BlockNode): number {
  return BLOCK_MARGIN_BOTTOM[block.type] ?? 0;
}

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
    <HStack gap={marker === null ? LIST_DOT_GAP : LIST_NUMBER_GAP} align="stretch">
      {marker === null ? (
        <View
          className="rounded-full bg-label-secondary"
          style={{
            width: LIST_DOT_SIZE,
            height: LIST_DOT_SIZE,
            marginTop: LIST_DOT_TOP,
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
// Quote: a 3pt rounded bar in the secondary fill, with the text one step quieter.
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
          style={{ marginBottom: BLOCK_GAP, marginTop: node.level > 1 ? HEADING_TOP : 0 }}
        >
          {node.children.map(renderInline)}
        </Heading>
      );
    // Both list flavours share one branch: only the marker differs, and both need the same long-press wiring.
    case "list":
    case "orderedList":
      return (
        <View key={key} style={{ marginBottom: BLOCK_GAP, gap: LIST_ITEM_GAP }}>
          {node.items.map((item, idx) => (
            <ListItem
              key={idx}
              marker={node.type === "orderedList" ? `${node.start + idx}.` : null}
              onLongPress={onLongPress}
            >
              {item.map(renderInline)}
            </ListItem>
          ))}
        </View>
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
        <LinearGradient
          pointerEvents="none"
          colors={[withAlpha(colors.background, 0), colors.background]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ position: "absolute", top: 0, right: 0, bottom: 0, width: cell.fadeWidth }}
        />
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
  const unitRefs = React.useRef(new Map<string, View>());
  const prefix = highlightPrefix ?? "";
  // Reparsing on every render would run the whole reply through the parser twice per menu open/close.
  const blocks = React.useMemo(() => parseMarkdown(source), [source]);
  const units = React.useMemo(() => groupIntoUnits(blocks), [blocks]);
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
  // Measure the unit's container and hand its top/bottom to the pill so it anchors above/below, not over the text.
  const open = (unitKey: string): void => {
    if (!onLongPressExcerpt) return;
    const space = anchorSpace.current;
    if (!space) return;
    const full = `${prefix}:${unitKey}`;
    const node = unitRefs.current.get(full);
    if (node) {
      node.measureInWindow((x, y, w, h) => {
        // A recycled or detached FlashList node measures as zeros; anchoring to that would park the menu at the top edge.
        if (w === 0 && h === 0) return;
        // Read here rather than cached on layout: an origin sampled at another moment carries whatever transform was
        // on screen then — a chat opened from the drawer lays out while the panel still covers it.
        space.measureInWindow((originX, originY) => {
          onLongPressExcerpt(
            full,
            anchorRelativeTo(
              { x, y, width: w, height: h },
              { x: originX, y: originY },
            ),
          );
        });
      });
    }
  };
  const setRef =
    (unitKey: string) =>
    (v: View | null): void => {
      const full = `${prefix}:${unitKey}`;
      if (v) unitRefs.current.set(full, v);
      else unitRefs.current.delete(full);
    };
  // Faintest fill tier: the menu's dim already spares this unit, so a heavier wash would only grey the text it
  // features. A class, not an inline style — it is a static conditional background, neither animated nor measured.
  const highlightClass = (unitKey: string): string | false =>
    activeHighlightKey === `${prefix}:${unitKey}` && "bg-fill-quaternary";
  if (isNative) {
    return (
      // The last block's gap would double the reply's own spacing, so it is pulled back out.
      <View className={clsx(className)} style={{ marginBottom: -BLOCK_GAP }} testID={testID}>
        <NativeMarkdown
          blocks={blocks}
          renderBlock={(node, key): React.ReactElement => renderBlock(node, key)}
          renderQuote={(children, key): React.ReactElement => (
            <QuoteBlock key={key}>{children}</QuoteBlock>
          )}
          {...(hitIndex !== undefined ? { hitIndex, wrapHit } : {})}
        />
      </View>
    );
  }
  // One container per unit: consecutive same-key blocks (a section) share it; a standalone list gets one per item.
  const out: React.ReactElement[] = [];
  let i = 0;
  while (i < blocks.length) {
    const unit = units[i];
    if ("itemKeys" in unit) {
      const block = blocks[i];
      const items =
        block.type === "list" || block.type === "orderedList"
          ? block.items
          : [];
      out.push(
        <View key={i} style={{ marginBottom: BLOCK_GAP, gap: LIST_ITEM_GAP }}>
          {items.map((item, idx) => {
            const iKey = unit.itemKeys[idx];
            const marker =
              block.type === "orderedList" && block.start !== undefined
                ? `${block.start + idx}.`
                : null;
            return (
              <View
                key={idx}
                ref={setRef(iKey)}
                className={clsx("-mx-2 px-2 rounded-xl", highlightClass(iKey))}
              >
                <ListItem marker={marker} onLongPress={(): void => open(iKey)}>
                  {item.map(renderInline)}
                </ListItem>
              </View>
            );
          })}
        </View>,
      );
      i += 1;
      continue;
    }
    const { key } = unit;
    const start = i;
    const grouped: React.ReactElement[] = [];
    while (i < blocks.length) {
      const u = units[i];
      if ("itemKeys" in u || u.key !== key) break;
      const isTail = i === blocks.length - 1 && blocks[i].type === "paragraph";
      const drawn = renderBlock(
        blocks[i],
        i,
        (): void => open(key),
        false,
        isTail ? trailing : undefined,
      );
      grouped.push(i === hitIndex ? wrapHit(drawn, i) : drawn);
      i += 1;
    }
    // Pad the top by whatever the last block's bottom margin exceeds the first block's top margin, then pull the same
    // amount back out — the box ends up vertically even without moving a single line of text.
    const balance = Math.max(
      0,
      marginBottomOf(blocks[i - 1]) -
        (BLOCK_MARGIN_TOP[blocks[start].type] ?? 0),
    );
    out.push(
      <View
        key={`u${start}`}
        ref={setRef(key)}
        style={{ paddingTop: balance, marginTop: -balance }}
        className={clsx("-mx-2 px-2 rounded-xl", highlightClass(key))}
      >
        {grouped}
      </View>,
    );
  }
  return (
    // The last block's gap would double the reply's own spacing, so it is pulled back out.
    <View
      className={clsx(className)}
      style={{ marginBottom: -BLOCK_GAP }}
      testID={testID}
    >
      <WideMarkerContext.Provider value={hasWideOrderedList(blocks)}>{out}</WideMarkerContext.Provider>
      {blocks.length > 0 && blocks[blocks.length - 1].type === "paragraph"
        ? null
        : trailing}
    </View>
  );
}
