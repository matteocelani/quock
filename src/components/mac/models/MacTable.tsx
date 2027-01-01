// The scrolling part of a model table: what stands above it, the head, which stays at the top, and the rows. The
// selected row is brought into view wherever the selection came from.

import React from "react";
import { ScrollView, View } from "react-native";
import type { MacTableColumn } from "@/components/mac/models/MacTableCell";
import { MacTableHead, type MacTableHeadProps } from "@/components/mac/models/MacTableHead";
import type { MacTableState } from "@/components/mac/models/useMacTable";
import { Text } from "@/components/ui/Text";
import { macModelsTable } from "@/lib/design/tokens/components/macModels";
import { MacKeys } from "@/lib/mac/MacKeys";
import { revealOffset } from "@/modules/models/lib/macModelTable";

const { headHeight, rowHeight, rowsTop, rowsBottom, side } = macModelsTable;
// The head is the second child, after what stands above the table.
const STICKY_HEAD = [1];
const SCROLL_THROTTLE_MS = 16;

export interface MacTableProps<C extends MacTableColumn> extends MacTableHeadProps<C> {
  table: MacTableState;
  names: readonly string[];
  // What the rows were filtered by, named when none is left.
  query: string;
  above?: React.ReactNode;
  children: React.ReactNode;
}

export function MacTable<C extends MacTableColumn>({
  table,
  names,
  query,
  above,
  children,
  ...head
}: MacTableProps<C>): React.ReactElement {
  const { keysRef, keys, selected, onKey, onFocusChange } = table;
  const scroll = React.useRef<ScrollView>(null);
  const place = React.useRef({ offset: 0, viewport: 0, rows: 0 });
  // By place, not by name: the list is read again every few seconds, and that must not undo a scroll.
  const index = selected === null ? -1 : names.indexOf(selected);
  React.useEffect(() => {
    const { offset, viewport, rows } = place.current;
    if (index === -1 || viewport === 0) return;
    const top = rows + rowsTop + index * rowHeight;
    const y = revealOffset({ top, height: rowHeight, covered: headHeight, offset, viewport });
    if (y !== null) scroll.current?.scrollTo({ y, animated: false });
  }, [index]);
  return (
    <MacKeys ref={keysRef} isFocusable hasAutoFocus keys={keys} onKey={onKey} onFocusChange={onFocusChange} style={FILL}>
      <ScrollView
        ref={scroll}
        className="flex-1"
        stickyHeaderIndices={STICKY_HEAD}
        scrollEventThrottle={SCROLL_THROTTLE_MS}
        onScroll={(event): void => {
          place.current.offset = event.nativeEvent.contentOffset.y;
        }}
        onLayout={(event): void => {
          place.current.viewport = event.nativeEvent.layout.height;
        }}
      >
        <View>{above}</View>
        <MacTableHead {...head} />
        <View
          onLayout={(event): void => {
            place.current.rows = event.nativeEvent.layout.y;
          }}
          style={{ paddingHorizontal: side, paddingTop: rowsTop, paddingBottom: rowsBottom }}
        >
          {children}
          {names.length === 0 && query.trim().length > 0 ? (
            <Text tone="muted" className="py-4 text-center">{`No Results for “${query.trim()}”`}</Text>
          ) : null}
        </View>
      </ScrollView>
    </MacKeys>
  );
}

const FILL = { flex: 1 } as const;
