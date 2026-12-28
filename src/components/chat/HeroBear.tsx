// The hero's bear on its aura, between the full tile and the compact one. The compact tile is drawn over the full one at
// the same size, so each rest state is the tile its frame draws and nothing swaps on the way.

import React from "react";
import Animated, {
  interpolate,
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";
import { SignatureAura } from "@/components/ui/SignatureAura";
import { BearTile } from "@/components/ui/Tile";
import { componentLayout } from "@/lib/design/tokens";

const FULL = componentLayout.tile.lg.size;
const COMPACT = componentLayout.tile.sm.size;

export interface HeroBearProps {
  // 0 full, 1 compact.
  compactness: SharedValue<number>;
}

export function HeroBear({ compactness }: HeroBearProps): React.ReactElement {
  const boxStyle = useAnimatedStyle(() => {
    const side = interpolate(compactness.value, [0, 1], [FULL, COMPACT]);
    return { width: side, height: side };
  });
  const auraStyle = useAnimatedStyle(() => ({
    opacity: 1 - compactness.value,
  }));
  // The full tile stays solid under the other one: two see-through tiles would let the aura show between them.
  const fullStyle = useAnimatedStyle(() => ({
    opacity: compactness.value < 1 ? 1 : 0,
    transform: [
      { scale: interpolate(compactness.value, [0, 1], [1, COMPACT / FULL]) },
    ],
  }));
  const compactStyle = useAnimatedStyle(() => ({
    opacity: compactness.value,
    transform: [
      { scale: interpolate(compactness.value, [0, 1], [FULL / COMPACT, 1]) },
    ],
  }));
  return (
    <Animated.View className="items-center justify-center" style={boxStyle}>
      <Animated.View
        className="absolute inset-0 items-center justify-center"
        style={auraStyle}
      >
        <SignatureAura />
      </Animated.View>
      <Animated.View className="absolute" style={fullStyle}>
        <BearTile size="lg" />
      </Animated.View>
      <Animated.View className="absolute" style={compactStyle}>
        <BearTile size="sm" />
      </Animated.View>
    </Animated.View>
  );
}
