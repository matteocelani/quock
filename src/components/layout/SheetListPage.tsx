// A SheetPage whose body is a long list: the same frame around a virtualized scroller, so hundreds of rows cost only
// the ones on screen.

import { FlashList, type FlashListRef } from "@shopify/flash-list";
import React, {
  useEffect,
  useRef,
  type ReactElement,
  type ReactNode,
} from "react";
import { SheetPageFrame } from "@/components/layout/SheetPageFrame";
import { componentLayout } from "@/lib/design/tokens";
import type { SpaceStep } from "@/lib/design/tokens/foundation";

export interface SheetListPageProps<T> {
  // Pinned above the list, as SheetPage pins it.
  header: ReactNode;
  gap: SpaceStep;
  rows: readonly T[];
  renderRow: (info: { item: T }) => ReactElement;
  rowKey: (row: T) => string;
  // What scrolls with the list above and below the rows, each `rowsGap` from them.
  before: ReactElement;
  after: ReactElement;
  rowsGap: SpaceStep;
  bottomRoom: number;
  fadeColor: string;
  // A new value starts the list from the top again (a search that changed).
  resetKey: string;
  testID?: string;
}

const KEEP_NOTHING_IN_PLACE = { disabled: true } as const;

export function SheetListPage<T>({
  header,
  gap,
  rows,
  renderRow,
  rowKey,
  before,
  after,
  rowsGap,
  bottomRoom,
  fadeColor,
  resetKey,
  testID,
}: SheetListPageProps<T>): React.ReactElement {
  const listRef = useRef<FlashListRef<T>>(null);
  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [resetKey]);
  return (
    <SheetPageFrame header={header} gap={gap} fadeColor={fadeColor}>
      {(scroll) => (
        <FlashList<T>
          ref={listRef}
          data={rows}
          renderItem={renderRow}
          keyExtractor={rowKey}
          ListHeaderComponent={before}
          ListHeaderComponentStyle={{ paddingBottom: rowsGap }}
          ListFooterComponent={after}
          ListFooterComponentStyle={{
            paddingTop: rows.length > 0 ? rowsGap : 0,
          }}
          contentContainerStyle={{
            paddingHorizontal: componentLayout.listSection.insetX,
            paddingBottom: bottomRoom,
          }}
          // A filtered list is a new list: holding the old first row in place would leave it scrolled past the top.
          maintainVisibleContentPosition={KEEP_NOTHING_IN_PLACE}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          {...scroll}
          testID={testID}
        />
      )}
    </SheetPageFrame>
  );
}
