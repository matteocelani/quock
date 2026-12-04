// The iOS 27 Scroll Edge Effect: content dissolves into a blur at the edge of a scroller instead of being cut off by
// it. A LinearGradient mask clamps the BlurView's visibility, so the blur is total at the edge and gone by the far end.

import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import MaskedView from "@react-native-masked-view/masked-view";
import React from "react";
import { Platform, StyleSheet, View } from "react-native";
import { withAlpha } from "@/lib/design/color";
import { maskPaint } from "@/lib/design/tokens";

export interface ScrollEdgeBlurProps {
  edge: "top" | "bottom";
  // Where the blur is total; it fades to nothing across this distance.
  height: number;
  intensity: number;
  // The page colour washed over the blur, solid at the edge and gone by `height`, so content leaves under it as the frames fade it.
  // `solid` keeps the wash fully opaque for that distance from the edge before it starts to fade (the status bar, the
  // strip under the composer), so nothing reads through where the frames show only the page.
  fade?: { color: string; height: number; solid?: number };
  // "blur" dissolves content into the masked blur; "hard" is a pushed page's frosted band, an even blur under `tint`;
  // "fade" is the `fade` wash alone, with no blur, for an edge content only leaves by.
  variant?: "blur" | "hard" | "fade";
  // The glass tint over the hard band.
  tint?: string;
}

export function ScrollEdgeBlur({
  edge,
  height,
  intensity,
  fade,
  variant = "blur",
  tint,
}: ScrollEdgeBlurProps): React.ReactElement | null {
  if (height <= 0) return null;
  const isTop = edge === "top";
  // `default` tint = no vibrancy wash, just blur; keeps text legible inside the transition zone.
  const androidFallback =
    Platform.OS === "ios"
      ? {}
      : { experimentalBlurMethod: "dimezisBlurView" as const };
  // Where the opaque band ends, as a share of the wash, measured from the edge.
  const solidShare = fade === undefined || fade.height <= 0 ? 0 : Math.min(1, Math.max(0, (fade.solid ?? 0) / fade.height));
  const wash =
    fade === undefined ? null : (
      <LinearGradient
        pointerEvents="none"
        colors={
          isTop
            ? [fade.color, fade.color, withAlpha(fade.color, 0)]
            : [withAlpha(fade.color, 0), fade.color, fade.color]
        }
        locations={isTop ? [0, solidShare, 1] : [0, 1 - solidShare, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={{ position: "absolute", left: 0, right: 0, height: fade.height, ...(isTop ? { top: 0 } : { bottom: 0 }) }}
      />
    );
  if (variant === "fade") return wash;
  if (variant === "hard") {
    return (
      <View
        pointerEvents="none"
        style={{ position: "absolute", left: 0, right: 0, height, ...(isTop ? { top: 0 } : { bottom: 0 }) }}
      >
        <BlurView tint="default" intensity={intensity} {...androidFallback} style={StyleSheet.absoluteFill} />
        {tint !== undefined ? <View style={[StyleSheet.absoluteFill, { backgroundColor: tint }]} /> : null}
      </View>
    );
  }
  return (
    <>
      <MaskedView
        pointerEvents="none"
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          height,
          ...(isTop ? { top: 0 } : { bottom: 0 }),
        }}
        maskElement={
          <LinearGradient
            colors={
              isTop
                ? [maskPaint.opaque, maskPaint.clear]
                : [maskPaint.clear, maskPaint.opaque]
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        }
      >
        <BlurView
          tint="default"
          intensity={intensity}
          {...androidFallback}
          style={StyleSheet.absoluteFill}
        />
      </MaskedView>
      {wash}
    </>
  );
}
