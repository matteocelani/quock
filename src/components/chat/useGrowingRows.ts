// How many rows a plain scrolling list draws: a screenful at first, one more each time the scroll nears the last row.

import { useCallback, useRef, useState } from "react";
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollViewProps } from "react-native";
import { componentLayout } from "@/lib/design/tokens";
import { useDevice } from "@/lib/device/DeviceProvider";

export interface GrowingRows {
  rowLimit: number;
  // Spread on the ScrollView; it stops listening to the scroll once every row is drawn.
  scrollProps: Pick<ScrollViewProps, "onScroll" | "onContentSizeChange" | "scrollEventThrottle">;
}

const SCROLL_THROTTLE_MS = 64;

const rowsFilling = (height: number): number => Math.ceil(height / componentLayout.drawer.rowMinHeight);

export function useGrowingRows(rowCount: number, initialScrollY = 0): GrowingRows {
  const { window } = useDevice();
  const screenful = rowsFilling(window.height);
  const [added, setAdded] = useState<number>(0);
  const rowLimit = rowsFilling(window.height + initialScrollY) + added;
  // Scroll events still queued while the new rows are laid out carry the old height, and would add more again.
  const isGrowingRef = useRef<boolean>(false);
  const onScroll = useCallback(
    ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>): void => {
      const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
      const roomBelow = contentSize.height - layoutMeasurement.height - contentOffset.y;
      if (isGrowingRef.current || roomBelow > layoutMeasurement.height) return;
      isGrowingRef.current = true;
      setAdded((n) => n + screenful);
    },
    [screenful],
  );
  const onContentSizeChange = useCallback((): void => {
    isGrowingRef.current = false;
  }, []);
  return {
    rowLimit,
    scrollProps: {
      onScroll: rowLimit < rowCount ? onScroll : undefined,
      onContentSizeChange,
      scrollEventThrottle: SCROLL_THROTTLE_MS,
    },
  };
}
