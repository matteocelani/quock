// A maker's logo at a row's size, with no tile: its letters when it has no logo, a box when nobody knows the maker.

import Box from "lucide-react-native/icons/box";
import Sparkles from "lucide-react-native/icons/sparkles";
import React from "react";
import { View } from "react-native";
import { PROVIDER_LOGOS } from "@/components/models/providerLogos";
import { Icon } from "@/components/ui/Icon";
import { Text } from "@/components/ui/Text";
import { macModelsTable } from "@/lib/design/tokens/components/macModels";
import { isAppleIntelligenceModel } from "@/lib/onDevice/appleIntelligence";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { providerOf } from "@/modules/models/lib/catalog";

export interface MacMakerMarkProps {
  model: string;
  // For a row filled with the accent.
  ink?: string;
}

const { mark, monogram, onAccent } = macModelsTable;

export function MacMakerMark({ model, ink }: MacMakerMarkProps): React.ReactElement {
  const colors = useThemeColors();
  const isApple = isAppleIntelligenceModel(model);
  const provider = isApple ? null : providerOf(model);
  const Logo = provider?.logo ? PROVIDER_LOGOS[provider.logo] : undefined;
  if (Logo !== undefined && ink === undefined) return <Logo width={mark} height={mark} color={colors.foreground} />;
  if (Logo !== undefined) {
    // A blue logo would sink into the accent, so each gets a tile of the row's ink.
    return (
      <View className="items-center justify-center" style={{ width: mark, height: mark, borderRadius: monogram.radius, backgroundColor: ink }}>
        <Logo width={onAccent} height={onAccent} color={colors.primary} />
      </View>
    );
  }
  if (provider?.monogram === undefined) {
    return <Icon icon={isApple ? Sparkles : Box} size={mark} stroke="row" color={ink ?? colors.labelSecondary} />;
  }
  return (
    <View
      className="items-center justify-center bg-fill-secondary"
      style={{ width: mark, height: mark, borderRadius: monogram.radius }}
    >
      <Text
        weight="semibold"
        tone="muted"
        style={{
          fontSize: monogram.fontSize,
          lineHeight: monogram.lineHeight,
          ...(ink === undefined ? {} : { color: ink }),
        }}
      >
        {provider.monogram}
      </Text>
    </View>
  );
}
