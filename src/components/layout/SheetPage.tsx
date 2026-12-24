// The inside of a sheet: a pinned header, then a body that scrolls under it and fades into the card at its edges.
// Where the sheet sits (a bottom sheet, a centred modal) is its presenter's business; this is only the page.

import React, { useRef, useState, type ReactNode } from "react";
import {
  ScrollView,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { ScrollEdgeBlur } from "@/components/layout/ScrollEdgeBlur";
import { Stack } from "@/components/ui/Stack";
import { componentLayout, sheetPrimitive } from "@/lib/design/tokens";
import type { SpaceStep } from "@/lib/design/tokens/foundation";
import { useDevice } from "@/lib/device/DeviceProvider";

// The body has to travel this far before the top fade shows, so a list at rest keeps its first row crisp.
const TOP_FADE_SCROLL = 4;
// The fade only needs the threshold crossing, not every frame.
const SCROLL_THROTTLE_MS = 64;

export interface SheetPageProps {
  // Pinned above the body: the sheet head, then any controls (tabs, search); each child sits `gap` from the next.
  header: ReactNode;
  children: ReactNode;
  gap: SpaceStep;
  // The body's own layout (bottom room, gaps); side padding is built in.
  contentStyle?: StyleProp<ViewStyle>;
  // Classes for the same body, such as `grow` for a state centred in the room left.
  contentClassName?: string;
  // A centred state sits in the room above the home indicator: the body's bottom pads by the inset instead.
  isBottomInsetPadded?: boolean;
  // The card's colour the body fades into at its edges; no fades when absent.
  fadeColor?: string;
  // Previews only: opens scrolled to the end, or this far.
  startsScrolled?: "end" | number;
  testID?: string;
}

export function SheetPage({
  header,
  children,
  gap,
  contentStyle,
  contentClassName,
  isBottomInsetPadded = false,
  fadeColor,
  startsScrolled,
  testID,
}: SheetPageProps): React.ReactElement {
  const { insets } = useDevice();
  const insetX = componentLayout.listSection.insetX;
  const scrollRef = useRef<ScrollView>(null);
  const [isScrolled, setIsScrolled] = useState<boolean>(startsScrolled !== undefined);
  const fade = sheetPrimitive.edgeFade;
  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>): void =>
    setIsScrolled(e.nativeEvent.contentOffset.y > TOP_FADE_SCROLL);
  return (
    <Stack gap={gap} className="flex-1" style={{ paddingHorizontal: insetX }}>
      {header}
      {/* The scroller spans the card, so its rows' shadows and swipes reach the edges; the padding goes back inside. */}
      <View className="flex-1" style={{ marginHorizontal: -insetX }}>
        <ScrollView
          ref={scrollRef}
          className="flex-1"
          {...(typeof startsScrolled === "number" ? { contentOffset: { x: 0, y: startsScrolled } } : {})}
          onContentSizeChange={(): void => {
            if (startsScrolled === "end") scrollRef.current?.scrollToEnd({ animated: false });
          }}
          contentContainerStyle={[
            { paddingHorizontal: insetX },
            contentStyle,
            isBottomInsetPadded ? { paddingBottom: insets.bottom } : null,
          ]}
          {...(contentClassName !== undefined ? { contentContainerClassName: contentClassName } : {})}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          {...(fadeColor !== undefined ? { onScroll: handleScroll, scrollEventThrottle: SCROLL_THROTTLE_MS } : {})}
          testID={testID}
        >
          {children}
        </ScrollView>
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
