// The reading column: thread, composer, banner and empty state share its width, centred in the pane, so their edges agree.

import clsx from "clsx";
import React from "react";
import { View } from "react-native";
import { componentLayout } from "@/lib/design/tokens";
import type { LayoutMetrics } from "@/lib/design/tokens/layout";
import { useDevice } from "@/lib/device/DeviceProvider";

type Surface = "thread" | "composer";

interface ReadingColumnProps {
  children: React.ReactNode;
  // What sits on the column, when it reaches past it: the thread's rows pad themselves, and on iPhone the thread and
  // the composer card sit wider than the 16 margin, as drawn (layoutMetrics).
  surface?: Surface;
  // The side padding a page draws itself: the box grows by it on each side, so the page's content lands on the column.
  inset?: number;
  // Fills the parent's height, for a page whose scroll and pinned foot live inside the column.
  isFullHeight?: boolean;
}

function surfaceInset(surface: Surface | undefined, metrics: LayoutMetrics): number {
  if (surface === "thread") return componentLayout.thread.rowPad + metrics.threadBleed;
  if (surface === "composer") return metrics.composerBleed;
  return 0;
}

export const ReadingColumn = React.memo(function ReadingColumn({
  children,
  surface,
  inset = 0,
  isFullHeight = false,
}: ReadingColumnProps): React.ReactElement {
  const { column, metrics } = useDevice();
  const reach = inset + surfaceInset(surface, metrics);
  // The column width already holds the device margins; max-w-full keeps it inside a parent narrower than the pane.
  const width = column.width + reach * 2;
  return (
    <View className={clsx("max-w-full self-center", isFullHeight && "flex-1")} style={{ width }}>
      {children}
    </View>
  );
});
