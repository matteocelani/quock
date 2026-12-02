// The soft wash behind a message a search hit opened: it shows at once and fades after a moment.

import React, { useEffect } from "react";
import { View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { componentLayout, timingsNamed } from "@/lib/design/tokens";
import { SEARCH_HIT_HIGHLIGHT_HOLD_MS } from "@/modules/chat/constants";

export interface SearchHitHighlightProps {
  children: React.ReactNode;
}

export function SearchHitHighlight({ children }: SearchHitHighlightProps): React.ReactElement {
  const wash = useSharedValue(1);
  useEffect(() => {
    wash.value = withDelay(
      SEARCH_HIT_HIGHLIGHT_HOLD_MS,
      withTiming(0, { duration: timingsNamed.searchHitFade, easing: Easing.out(Easing.quad) }),
    );
  }, [wash]);
  const style = useAnimatedStyle(() => ({ opacity: wash.value }));
  const layout = componentLayout.searchHit;
  return (
    <View style={{ marginHorizontal: -layout.bleed, paddingHorizontal: layout.bleed, paddingVertical: layout.padY }}>
      <Animated.View
        pointerEvents="none"
        className="absolute inset-0 bg-fill-tertiary"
        style={[{ borderRadius: layout.radius }, style]}
      />
      {children}
    </View>
  );
}
