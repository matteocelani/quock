// The soft wash behind a message a search hit opened: it shows at once and fades after a moment.

import React, { useEffect } from "react";
import { View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { componentLayout, timingsNamed } from "@/lib/design/tokens";
import { SEARCH_HIT_HIGHLIGHT_HOLD_MS } from "@/modules/chat/constants";

// Dev previews only: keeps the wash up, so the frame that draws it can be compared. False in the shipped app.
export const devPreviewHoldSearchHit: { current: boolean } = { current: false };

export interface SearchHitHighlightProps {
  children: React.ReactNode;
  // "block" washes one paragraph of a reply, bleeding past its text; "row" washes a whole message row.
  variant?: "row" | "block";
}

// design: 40-chats.html#Chats · search hit opened
export function SearchHitHighlight({ children, variant = "row" }: SearchHitHighlightProps): React.ReactElement {
  const wash = useSharedValue(1);
  useEffect(() => {
    if (devPreviewHoldSearchHit.current) return;
    wash.value = withDelay(
      SEARCH_HIT_HIGHLIGHT_HOLD_MS,
      withTiming(0, { duration: timingsNamed.searchHitFade, easing: Easing.out(Easing.quad) }),
    );
  }, [wash]);
  const style = useAnimatedStyle(() => ({ opacity: wash.value }));
  const layout = componentLayout.searchHit;
  const isBlock = variant === "block";
  // The row already carries the reading margin, so its wash is placed from the screen edge, just past the text; a
  // block's wash bleeds the same distance past its own text.
  const inset = isBlock ? 0 : layout.insetX;
  return (
    <View
      style={
        isBlock
          ? { paddingVertical: layout.padY, paddingHorizontal: layout.bleedX, marginHorizontal: -layout.bleedX }
          : { paddingVertical: layout.padY }
      }
    >
      <Animated.View
        pointerEvents="none"
        className="absolute bg-fill-tertiary"
        style={[{ top: 0, bottom: 0, left: inset, right: inset, borderRadius: layout.radius }, style]}
      />
      {children}
    </View>
  );
}
