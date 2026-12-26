// What every sheet page shares around its scroller: the pinned header, the side room, and the fades at the body's edges.

import React, { useCallback, useState, type ReactNode } from "react";
import {
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { ScrollEdgeBlur } from "@/components/layout/ScrollEdgeBlur";
import { Stack } from "@/components/ui/Stack";
import { componentLayout, sheetPrimitive } from "@/lib/design/tokens";
import type { SpaceStep } from "@/lib/design/tokens/foundation";

// The body has to travel this far before the top fade shows, so a list at rest keeps its first row crisp.
const TOP_FADE_SCROLL = 4;
// The fade only needs the threshold crossing, not every frame.
const SCROLL_THROTTLE_MS = 64;

// What the scroller takes so the top fade follows it; empty when the page has no fades.
export interface SheetScrollProps {
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  scrollEventThrottle?: number;
}

interface SheetPageFrameProps {
  header: ReactNode;
  gap: SpaceStep;
  fadeColor?: string;
  isInitiallyScrolled?: boolean;
  children: (scroll: SheetScrollProps) => ReactNode;
}

export function SheetPageFrame({
  header,
  gap,
  fadeColor,
  isInitiallyScrolled = false,
  children,
}: SheetPageFrameProps): React.ReactElement {
  const insetX = componentLayout.listSection.insetX;
  const [isScrolled, setIsScrolled] = useState<boolean>(isInitiallyScrolled);
  const fade = sheetPrimitive.edgeFade;
  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>): void =>
      setIsScrolled(e.nativeEvent.contentOffset.y > TOP_FADE_SCROLL),
    [],
  );
  return (
    <Stack gap={gap} className="flex-1" style={{ paddingHorizontal: insetX }}>
      {header}
      {/* The scroller spans the card, so its rows' shadows and swipes reach the edges; the padding goes back inside. */}
      <View className="flex-1" style={{ marginHorizontal: -insetX }}>
        {children(
          fadeColor !== undefined
            ? {
                onScroll: handleScroll,
                scrollEventThrottle: SCROLL_THROTTLE_MS,
              }
            : {},
        )}
        {fadeColor !== undefined && isScrolled ? (
          <ScrollEdgeBlur
            edge="top"
            height={fade.top}
            intensity={0}
            variant="fade"
            fade={{ color: fadeColor, height: fade.top }}
          />
        ) : null}
        {fadeColor !== undefined ? (
          <ScrollEdgeBlur
            edge="bottom"
            height={fade.bottom}
            intensity={0}
            variant="fade"
            fade={{ color: fadeColor, height: fade.bottom }}
          />
        ) : null}
      </View>
    </Stack>
  );
}
