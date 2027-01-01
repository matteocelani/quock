// The React fallback's long-press excerpt units (see groupIntoUnits): one measured container per unit, so its highlight
// is continuous and the menu anchors to its bounds. Markdown hands in how a block and a list item are drawn.

import clsx from "clsx";
import React from "react";
import { View } from "react-native";
import { shallow } from "zustand/shallow";
import { Stack } from "@/components/ui/Stack";
import { nativeText } from "@/lib/design/tokens";
import { grow, useReadingScale } from "@/lib/device/readingScale";
import { anchorRelativeTo } from "@/lib/geometry/anchorRect";
import { groupIntoUnits } from "@/lib/markdown/groupIntoUnits";
import type { BlockNode, InlineNode } from "@/lib/markdown/parseMarkdown";
import type { AnchorRect } from "@/lib/types/geometry";

// Hands the unit's message-scoped key and its on-screen bounds; the text is resolved from the reply when acted on.
export type OnLongPressExcerpt = (key: string, anchor: AnchorRect) => void;

// A unit's measured box swallows its children's vertical margins, so it reads bottom-heavy when highlighted. These
// mirror Markdown's block margins so the box can be balanced. The frame stacks blocks 12 apart, lists 4.
const BLOCK_GAP = nativeText.blockGap;
const LIST_ITEM_GAP = nativeText.listGap;
// Markdown draws the rule with my-4, which NativeWind's 14px rem renders at 14pt.
const RULE_MARGIN = 14;
const BLOCK_MARGIN_TOP: Partial<Record<BlockNode["type"], number>> = {
  heading: nativeText.headingTop,
  rule: RULE_MARGIN,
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
  rule: RULE_MARGIN,
};

function marginBottomOf(block: BlockNode): number {
  return BLOCK_MARGIN_BOTTOM[block.type] ?? 0;
}

export interface ExcerptUnitsProps {
  blocks: BlockNode[];
  // Namespace prepended to unit keys so highlights never collide across messages.
  prefix: string;
  anchorSpace: React.RefObject<View | null>;
  onLongPressExcerpt?: OnLongPressExcerpt;
  activeHighlightKey?: string;
  trailing?: React.ReactNode;
  hitIndex?: number;
  wrapHit: (element: React.ReactElement, key: number) => React.ReactElement;
  renderBlock: (
    node: BlockNode,
    key: number,
    onLongPress: () => void,
    trailing?: React.ReactNode,
  ) => React.ReactElement;
  // Null marker draws the bullet dot; a string is the ordered marker ("2.").
  renderItem: (marker: string | null, item: InlineNode[], onLongPress: () => void) => React.ReactElement;
}

interface UnitTrigger {
  // Full key (prefix:unitKey), as the menu and the highlight name the unit.
  unitKey: string;
  anchorSpace: React.RefObject<View | null>;
  onLongPressExcerpt?: OnLongPressExcerpt;
}

// Measure the unit's container and hand its top/bottom to the pill so it anchors above/below, not over the text.
function useUnitTrigger({ unitKey, anchorSpace, onLongPressExcerpt }: UnitTrigger): {
  unitRef: React.RefObject<View | null>;
  open: () => void;
} {
  const unitRef = React.useRef<View | null>(null);
  const open = React.useCallback((): void => {
    if (!onLongPressExcerpt) return;
    const space = anchorSpace.current;
    if (!space) return;
    unitRef.current?.measureInWindow((x, y, w, h) => {
      // A recycled or detached FlashList node measures as zeros; anchoring to that would park the menu at the top edge.
      if (w === 0 && h === 0) return;
      // Read here rather than cached on layout: an origin sampled at another moment carries whatever transform was
      // on screen then — a chat opened from the drawer lays out while the panel still covers it.
      space.measureInWindow((originX, originY) => {
        onLongPressExcerpt(
          unitKey,
          anchorRelativeTo(
            { x, y, width: w, height: h },
            { x: originX, y: originY },
          ),
        );
      });
    });
  }, [anchorSpace, onLongPressExcerpt, unitKey]);
  return { unitRef, open };
}

// Faintest fill tier: the menu's dim already spares this unit, so a heavier wash would only grey the text it
// features. A class, not an inline style — it is a static conditional background, neither animated nor measured.
function unitClass(isHighlighted: boolean): string {
  return clsx("-mx-2 px-2 rounded-xl", isHighlighted && "bg-fill-quaternary");
}

interface ItemUnitProps extends UnitTrigger, Pick<ExcerptUnitsProps, "renderItem"> {
  marker: string | null;
  item: InlineNode[];
  isHighlighted: boolean;
}
const ItemUnit = React.memo(function ItemUnit({
  marker,
  item,
  isHighlighted,
  renderItem,
  ...trigger
}: ItemUnitProps): React.ReactElement {
  const { unitRef, open } = useUnitTrigger(trigger);
  return (
    <View ref={unitRef} className={unitClass(isHighlighted)}>
      {renderItem(marker, item, open)}
    </View>
  );
});

interface BlockUnitProps extends UnitTrigger, Pick<ExcerptUnitsProps, "trailing" | "hitIndex" | "wrapHit" | "renderBlock"> {
  blocks: BlockNode[];
  // The first block's place in the reply, which its key and `hitIndex` count from.
  start: number;
  isHighlighted: boolean;
}
// The unit's blocks are sliced anew each time, so they are compared one by one.
function isSameUnit(
  { blocks, ...prev }: BlockUnitProps,
  { blocks: nextBlocks, ...next }: BlockUnitProps,
): boolean {
  return shallow(blocks, nextBlocks) && shallow(prev, next);
}
const BlockUnit = React.memo(function BlockUnit({
  blocks,
  start,
  isHighlighted,
  trailing,
  hitIndex,
  wrapHit,
  renderBlock,
  ...trigger
}: BlockUnitProps): React.ReactElement {
  const { unitRef, open } = useUnitTrigger(trigger);
  // Pad the top by whatever the last block's bottom margin exceeds the first block's top margin, then pull the same
  // amount back out — the box ends up vertically even without moving a single line of text.
  const balance = Math.max(
    0,
    marginBottomOf(blocks[blocks.length - 1]) -
      (BLOCK_MARGIN_TOP[blocks[0].type] ?? 0),
  );
  return (
    <View
      ref={unitRef}
      style={{ paddingTop: balance, marginTop: -balance }}
      className={unitClass(isHighlighted)}
    >
      {blocks.map((block, offset) => {
        const index = start + offset;
        const drawn = renderBlock(block, index, open, offset === blocks.length - 1 ? trailing : undefined);
        return index === hitIndex ? wrapHit(drawn, index) : drawn;
      })}
    </View>
  );
}, isSameUnit);

export function ExcerptUnits({
  blocks,
  prefix,
  anchorSpace,
  onLongPressExcerpt,
  activeHighlightKey,
  trailing,
  hitIndex,
  wrapHit,
  renderBlock,
  renderItem,
}: ExcerptUnitsProps): React.ReactElement {
  const scale = useReadingScale();
  const units = React.useMemo(() => groupIntoUnits(blocks), [blocks]);
  // What every unit takes; `onLongPressExcerpt` stays out when absent, since the units take it as optional.
  const triggerOf = (key: string): UnitTrigger & { isHighlighted: boolean } => {
    const unitKey = `${prefix}:${key}`;
    return {
      unitKey,
      anchorSpace,
      isHighlighted: activeHighlightKey === unitKey,
      ...(onLongPressExcerpt !== undefined ? { onLongPressExcerpt } : {}),
    };
  };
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
        <Stack key={i} style={{ gap: grow(LIST_ITEM_GAP, scale), marginBottom: grow(BLOCK_GAP, scale) }}>
          {items.map((item, idx) => (
            <ItemUnit
              key={idx}
              {...triggerOf(unit.itemKeys[idx])}
              marker={
                block.type === "orderedList" && block.start !== undefined
                  ? `${block.start + idx}.`
                  : null
              }
              item={item}
              renderItem={renderItem}
            />
          ))}
        </Stack>,
      );
      i += 1;
      continue;
    }
    const { key } = unit;
    const start = i;
    while (i < blocks.length) {
      const u = units[i];
      if ("itemKeys" in u || u.key !== key) break;
      i += 1;
    }
    const isTail = i === blocks.length && blocks[i - 1].type === "paragraph";
    const hasHit = hitIndex !== undefined && hitIndex >= start && hitIndex < i;
    out.push(
      <BlockUnit
        key={`u${start}`}
        {...triggerOf(key)}
        blocks={blocks.slice(start, i)}
        start={start}
        trailing={isTail ? trailing : undefined}
        hitIndex={hasHit ? hitIndex : undefined}
        wrapHit={wrapHit}
        renderBlock={renderBlock}
      />,
    );
  }
  return <>{out}</>;
}
