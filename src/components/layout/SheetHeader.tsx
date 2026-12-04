// The design's sheet head (.q-sheet-head): × on the leading edge, the title centred, a confirm on the trailing edge.
// It carries the sheet's drag, so a sheet without a grabber still pulls down by its head.

import React from "react";
import { Text, View } from "react-native";
import { SheetDragZone } from "@/components/layout/Sheet";
import { sheetPrimitive, size } from "@/lib/design/tokens";

export interface SheetHeaderProps {
  title: string;
  /** Leading slot: the × circle (or a back chevron on a page inside the sheet). */
  left?: React.ReactNode;
  /** Trailing slot: the confirm (an accent ✓ circle or a Save pill). */
  right?: React.ReactNode;
  /** False when the sheet's content already pads 16 from the card's sides. */
  isInset?: boolean;
  /** Caps how far the title grows with Dynamic Type, so it keeps the head beside the slots at accessibility sizes. */
  titleMaxFontScale?: number;
  testID?: string;
}

export function SheetHeader({
  title,
  left,
  right,
  isInset = true,
  titleMaxFontScale,
  testID,
}: SheetHeaderProps): React.ReactElement {
  return (
    <SheetDragZone>
      <View
        className="flex-row items-center"
        style={{ minHeight: sheetPrimitive.headMinHeight, paddingHorizontal: isInset ? sheetPrimitive.headInsetX : 0, gap: 8 }}
        testID={testID}
      >
        {/* Both slots share the free width, so the title stays on the card's centre whatever each holds. */}
        <View className="flex-1 flex-row items-center justify-start" style={{ minWidth: size.hitTargetMin }}>
          {left}
        </View>
        <Text
          className="shrink text-center font-sans font-semibold text-foreground text-headline"
          numberOfLines={1}
          maxFontSizeMultiplier={titleMaxFontScale}
          accessibilityRole="header"
        >
          {title}
        </Text>
        <View className="flex-1 flex-row items-center justify-end" style={{ minWidth: size.hitTargetMin }}>
          {right}
        </View>
      </View>
    </SheetDragZone>
  );
}
