// How wide each column of a table is: as drawn while its words fit, and wider only from room the reading column has left.

import { markdownTable } from "@/lib/design/tokens/components/conversation";
import { macThread } from "@/lib/design/tokens/components/macThread";
import { grow } from "@/lib/device/readingScale";

const TABLE = macThread.table;

// `longest` is the character count of each column's longest cell.
export function tableColumns(longest: readonly number[], available: number, scale: number): number[] {
  const base = grow(TABLE.column, scale);
  const extra = longest.map((count) =>
    Math.max(0, grow(count * TABLE.glyphWidth, scale) + markdownTable.padX * 2 - base),
  );
  const wanted = extra.reduce((sum, value) => sum + value, 0);
  const room = Math.max(0, available - base * longest.length);
  const share = wanted === 0 ? 0 : Math.min(1, room / wanted);
  return extra.map((value) => Math.floor(base + value * share));
}
