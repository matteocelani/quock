// The composer's Search / Thinking toggle: an accent-washed pill when on, an outlined one when off.

import { type LucideIcon } from "lucide-react-native";
import React from "react";
import { View } from "react-native";
import { Pressable } from "@/components/ui/Pressable";
import { ScaledText } from "@/components/ui/ScaledText";
import { useTextScale } from "@/lib/device/textScale";
import { withAlpha } from "@/lib/design/color";
import { componentLayout, iconSize, opacity, strokeWidth } from "@/lib/design/tokens";
import { textScaleCap } from "@/lib/design/tokens/foundation";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export interface PillToggleProps {
  icon: LucideIcon;
  label: string;
  isOn: boolean;
  onPress: () => void;
  testID?: string;
  // What VoiceOver reads when it differs from the short word on the pill ("Web search" for Search).
  accessibilityLabel?: string;
}

export function PillToggle({ icon: Icon, label, isOn, onPress, testID, accessibilityLabel }: PillToggleProps): React.ReactElement {
  const colors = useThemeColors();
  // At accessibility sizes the pill is frame 054's: taller, with a bigger disc; it grows with the text, up to 24pt.
  const isLarge = useTextScale().isLarge;
  const regular = componentLayout.pillToggle;
  const layout = isLarge ? { ...regular, ...regular.ax } : regular;
  // The off outline counts inside the pill's height, as the frames draw it.
  const stroke = componentLayout.listSection.stroke;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityState={{ checked: isOn }}
      accessibilityLabel={accessibilityLabel ?? label}
      testID={testID}
      className="rounded-full"
      style={{
        backgroundColor: isOn ? withAlpha(colors.primary, opacity.pillToggleWash) : "transparent",
        borderWidth: isOn ? 0 : stroke,
        borderColor: colors.separatorOpaque,
      }}
    >
      {/* The row lives inside: Pressable wraps its children, so a gap or padding on it would not reach them. */}
      <View
        className="flex-row items-center"
        style={{
          ...(isLarge ? { minHeight: isOn ? layout.height : layout.height - 2 * stroke } : { height: isOn ? layout.height : layout.height - 2 * stroke }),
          paddingLeft: isOn ? layout.padLeftOn : layout.padLeftOff,
          paddingRight: layout.padRight,
          gap: layout.gap,
        }}
      >
      {isOn ? (
        <View
          className="items-center justify-center rounded-full"
          style={{ width: layout.glyphDisc, height: layout.glyphDisc, backgroundColor: colors.primary }}
        >
          <Icon size={layout.glyph} color={colors.primaryForeground} strokeWidth={strokeWidth.bold} />
        </View>
      ) : (
        <Icon size={isLarge ? iconSize["2xl"] : iconSize.md} color={colors.labelSecondary} strokeWidth={strokeWidth.bold} />
      )}
      <ScaledText
        className={isOn ? "font-sans font-semibold text-subhead text-primary" : "font-sans font-semibold text-subhead text-label-secondary"}
        {...(isLarge ? { maxFontSizeMultiplier: textScaleCap.control } : {})}
      >
        {label}
      </ScaledText>
      </View>
    </Pressable>
  );
}
