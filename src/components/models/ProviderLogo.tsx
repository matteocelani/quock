// A provider's mark on a neutral tile; a provider with no logo of its own gets a monogram, and a model nobody knows
// the maker of gets an empty tile, so every row keeps the same left edge.

import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { PROVIDER_LOGOS } from "@/components/models/providerLogos";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import type { Provider } from "@/modules/models/lib/catalog";

export type ProviderLogoSize = "sm" | "md" | "lg" | "xl";

// Tile, corner radius and mark per size: the design's q-logo (30), -md (36), -lg (48) and -xl (52).
const SIZES: Record<ProviderLogoSize, { tile: number; radius: number; mark: number }> = {
  sm: { tile: 30, radius: 9, mark: 18 },
  md: { tile: 36, radius: 11, mark: 20 },
  lg: { tile: 48, radius: 14, mark: 26 },
  xl: { tile: 52, radius: 15, mark: 28 },
};

export interface ProviderLogoProps {
  provider: Provider | null;
  size?: ProviderLogoSize;
  // The accessibility-size rows draw a larger tile than the four named sizes.
  tile?: number;
  radius?: number;
  mark?: number;
  testID?: string;
}

export function ProviderLogo({
  provider,
  size = "sm",
  tile,
  radius,
  mark,
  testID,
}: ProviderLogoProps): React.ReactElement {
  const colors = useThemeColors();
  const base = SIZES[size];
  const box = { width: tile ?? base.tile, height: tile ?? base.tile, borderRadius: radius ?? base.radius };
  const Logo = provider?.logo ? PROVIDER_LOGOS[provider.logo] : undefined;
  const isMonogram = provider?.monogram !== undefined && Logo === undefined;
  return (
    <View
      className="items-center justify-center"
      style={[
        box,
        isMonogram
          ? { backgroundColor: colors.fillTertiary }
          : { backgroundColor: colors.surfaceRaisedTile, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.separator },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={testID}
    >
      {Logo ? <Logo width={mark ?? base.mark} height={mark ?? base.mark} color={colors.foreground} /> : null}
      {isMonogram ? (
        <Text className="font-sans font-bold text-foreground" style={{ fontSize: 11, lineHeight: 14, letterSpacing: -0.2 }}>
          {provider?.monogram}
        </Text>
      ) : null}
    </View>
  );
}
