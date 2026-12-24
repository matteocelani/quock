// A provider's mark on a neutral tile: a monogram when it has no logo, an empty tile when the maker is unknown, so
// every row keeps the same left edge; a glyph of the app's own (Apple Intelligence) can take the mark's place.

import React from "react";
import { StyleSheet, View } from "react-native";
import { PROVIDER_LOGOS } from "@/components/models/providerLogos";
import { Text } from "@/components/ui/Text";
import { componentLayout } from "@/lib/design/tokens";
import { useTextScale } from "@/lib/device/textScale";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import type { Provider } from "@/modules/models/lib/catalog";

export type ProviderLogoSize = "sm" | "md" | "lg" | "xl";

export interface ProviderLogoProps {
  provider: Provider | null;
  // The design's q-logo (30), -md (36), -lg (48) and -xl (52); accessibility sizes step sm and md up, and xl's mark.
  size?: ProviderLogoSize;
  // Drawn in place of the provider's mark.
  children?: React.ReactNode;
  testID?: string;
}

export function ProviderLogo({ provider, size = "sm", children, testID }: ProviderLogoProps): React.ReactElement {
  const colors = useThemeColors();
  const { isLarge } = useTextScale();
  const tier = componentLayout.modelPicker.logo[size];
  const { tile, radius, mark } = isLarge ? { ...tier, ...tier.ax } : tier;
  const Logo = children === undefined && provider?.logo ? PROVIDER_LOGOS[provider.logo] : undefined;
  const isMonogram = children === undefined && provider?.monogram !== undefined && Logo === undefined;
  return (
    <View
      className={isMonogram ? "items-center justify-center bg-fill-tertiary" : "items-center justify-center bg-surface-raised-tile"}
      style={[
        { width: tile, height: tile, borderRadius: radius },
        isMonogram ? null : { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.separator },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={testID}
    >
      {children}
      {Logo ? <Logo width={mark} height={mark} color={colors.foreground} /> : null}
      {isMonogram ? (
        <Text variant="caption2" weight="bold">
          {provider?.monogram}
        </Text>
      ) : null}
    </View>
  );
}
