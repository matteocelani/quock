// The design's tag (.q-tag): a small label on fill, or outlined (.q-tag-outline) when it states a fact rather than a state.
// It grows with the text at accessibility sizes instead of clipping it.

import React from "react";
import { StyleSheet, View } from "react-native";
import { ScaledText } from "@/components/ui/ScaledText";
import { useTextScale } from "@/lib/device/textScale";
import { componentLayout } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export type TagVariant = "fill" | "outline";

export interface TagProps {
  label: string;
  variant?: TagVariant;
}

export function Tag({ label, variant = "fill" }: TagProps): React.ReactElement {
  const colors = useThemeColors();
  const layout = useTextScale().isLarge ? componentLayout.tag.ax : componentLayout.tag;
  const isOutline = variant === "outline";
  return (
    <View
      className={isOutline ? "items-center justify-center" : "items-center justify-center bg-fill-tertiary"}
      style={{
        minHeight: layout.height,
        paddingHorizontal: layout.padX,
        borderRadius: layout.radius,
        ...(isOutline ? { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.separatorOpaque } : null),
      }}
    >
      <ScaledText className="font-sans font-semibold text-caption-1 text-label-secondary">{label}</ScaledText>
    </View>
  );
}
