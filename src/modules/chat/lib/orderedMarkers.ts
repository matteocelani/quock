import type { BlockNode } from "@/lib/markdown/parseMarkdown";
import { WIDE_ORDERED_MARKER_FROM } from "@/modules/chat/constants";

// One reply shares the wide column across loose and quoted lists, which the parser otherwise splits into separate blocks.
export function hasWideOrderedList(blocks: readonly BlockNode[]): boolean {
  return blocks.some((block) => {
    if (block.type === "orderedList") {
      return block.start + block.items.length - 1 >= WIDE_ORDERED_MARKER_FROM;
    }
    return block.type === "blockquote" && hasWideOrderedList(block.children);
  });
}
