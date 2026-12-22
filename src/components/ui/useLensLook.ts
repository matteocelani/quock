// How a control part looks as a lens: solid at rest, clear with a light rim while held or travelling. Plain colour and
// rim, no glass: these parts live inside cards and sheets, where glass does not go.

import { useEffect, useMemo } from "react";
import type { ViewStyle } from "react-native";
import {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import { withAlpha } from "@/lib/design/color";
import { componentLayout } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const LENS = componentLayout.controlLens;

interface LensColors {
  fill: string;
  clear: string;
  rimOff: string;
  rimOn: string;
}

// `lens` runs 0 (solid) to 1 (lens); `fill` is the part's colour at rest, a hex.
export function useLensLook(
  lens: SharedValue<number>,
  fill: string,
): ReturnType<typeof useAnimatedStyle<ViewStyle>> {
  // The rim is the light a lens catches: the knob's own white in both themes.
  const rim = useThemeColors().thumbFill;
  const lensColors = useMemo<LensColors>(
    () => ({
      fill,
      clear: withAlpha(fill, LENS.fillAlpha),
      rimOff: withAlpha(rim, 0),
      rimOn: withAlpha(rim, LENS.rimAlpha),
    }),
    [fill, rim],
  );
  // Through a shared value, so a theme change reaches the worklet.
  const colors = useSharedValue<LensColors>(lensColors);
  useEffect(() => {
    colors.value = lensColors;
  }, [colors, lensColors]);
  return useAnimatedStyle<ViewStyle>(() => ({
    backgroundColor: interpolateColor(
      lens.value,
      [0, 1],
      [colors.value.fill, colors.value.clear],
    ),
    borderWidth: LENS.rimWidth,
    borderColor: interpolateColor(
      lens.value,
      [0, 1],
      [colors.value.rimOff, colors.value.rimOn],
    ),
  }));
}
