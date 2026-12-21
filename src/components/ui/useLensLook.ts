// How a control part looks as a lens: solid at rest, clear with a light rim while held or travelling. Plain colour and
// rim, no glass: these parts live inside cards and sheets, where glass does not go.

import {
  interpolateColor,
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";
import type { ViewStyle } from "react-native";
import { withAlpha } from "@/lib/design/color";
import { componentLayout } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const LENS = componentLayout.controlLens;

// `lens` runs 0 (solid) to 1 (lens); `fill` is the part's colour at rest, a hex.
export function useLensLook(
  lens: SharedValue<number>,
  fill: string,
): ReturnType<typeof useAnimatedStyle<ViewStyle>> {
  // The rim is the light a lens catches: the knob's own white in both themes.
  const rim = useThemeColors().thumbFill;
  const clear = withAlpha(fill, LENS.fillAlpha);
  const rimOff = withAlpha(rim, 0);
  const rimOn = withAlpha(rim, LENS.rimAlpha);
  return useAnimatedStyle<ViewStyle>(() => ({
    backgroundColor: interpolateColor(lens.value, [0, 1], [fill, clear]),
    borderWidth: LENS.rimWidth,
    borderColor: interpolateColor(lens.value, [0, 1], [rimOff, rimOn]),
  }));
}
