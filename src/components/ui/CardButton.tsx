// Full-width pill on the card surface (Sign Out, Forget All, Delete All Data), with an optional footnote below.

import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Pressable } from "@/components/ui/Pressable";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, motion } from "@/lib/design/tokens";

export interface CardButtonProps {
  label: string;
  onPress?: () => void;
  isDestructive?: boolean;
  caption?: string;
  testID?: string;
}

export function CardButton({
  label,
  onPress,
  isDestructive = false,
  caption,
  testID,
}: CardButtonProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View style={{ gap: componentLayout.listSection.labelGap }}>
      <Pressable
        onPress={onPress}
        scale={motion.scalePressFirm}
        accessibilityLabel={label}
        testID={testID}
      >
        <View
          className="items-center justify-center bg-card px-5 rounded-full"
          style={{
            height: componentLayout.button.heightLarge,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.separator,
          }}
        >
          <Text
            className={`font-sans font-semibold text-body text-center ${isDestructive ? "text-destructive" : "text-label"}`}
          >
            {label}
          </Text>
        </View>
      </Pressable>
      {caption ? (
        <Text
          className="font-sans text-footnote text-label-secondary"
          style={{ paddingHorizontal: componentLayout.listSection.insetX }}
        >
          {caption}
        </Text>
      ) : null}
    </View>
  );
}
