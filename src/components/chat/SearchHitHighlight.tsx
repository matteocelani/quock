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
}

export function SearchHitHighlight({ children }: SearchHitHighlightProps): React.ReactElement {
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
  return (
    <View style={{ paddingVertical: layout.padY }}>
      {/* The row already carries the reading margin, so the wash is placed from the screen edge, just past the text. */}
      <Animated.View
        pointerEvents="none"
        className="absolute bg-fill-tertiary"
        style={[
          {
            top: 0,
            bottom: 0,
            left: layout.insetX,
            right: layout.insetX,
            borderRadius: layout.radius,
          },
          style,
        ]}
      />
      {children}
    </View>
  );
}
