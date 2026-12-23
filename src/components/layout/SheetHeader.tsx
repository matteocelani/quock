// The design's sheet head (.q-sheet-head): × on the leading edge, the title centred, a confirm on the trailing edge.
// It carries the sheet's drag, so a sheet without a grabber still pulls down by its head.

import React from "react";
import { SheetDragZone } from "@/components/layout/SheetDragZone";
import { Heading } from "@/components/ui/Heading";
import { HStack } from "@/components/ui/HStack";
import { sheetPrimitive, size } from "@/lib/design/tokens";
import type { TextScaleCap } from "@/lib/design/tokens/foundation";

export interface SheetHeaderProps {
  title: string;
  /** Leading slot: the × circle (or a back chevron on a page inside the sheet). */
  left?: React.ReactNode;
  /** Trailing slot: the confirm (an accent ✓ circle or a Save pill). */
  right?: React.ReactNode;
  /** False when the sheet's content already pads 16 from the card's sides. */
  isInset?: boolean;
  /** Caps how far the title grows with Dynamic Type, so it keeps the head beside the slots at accessibility sizes. */
  titleCap?: TextScaleCap;
  testID?: string;
}

export function SheetHeader({
  title,
  left,
  right,
  isInset = true,
  titleCap,
  testID,
}: SheetHeaderProps): React.ReactElement {
  return (
    <SheetDragZone>
      <HStack
        gap={8}
        style={{ minHeight: sheetPrimitive.headMinHeight, paddingHorizontal: isInset ? sheetPrimitive.headInsetX : 0 }}
        testID={testID}
      >
        {/* Both slots share the free width, so the title stays on the card's centre whatever each holds. */}
        <HStack justify="start" className="flex-1" style={{ minWidth: size.hitTargetMin }}>
          {left}
        </HStack>
        <Heading cap={titleCap} className="shrink text-center" numberOfLines={1}>
          {title}
        </Heading>
        <HStack justify="end" className="flex-1" style={{ minWidth: size.hitTargetMin }}>
          {right}
        </HStack>
      </HStack>
    </SheetDragZone>
  );
}
