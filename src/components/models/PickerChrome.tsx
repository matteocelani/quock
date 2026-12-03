// The head of the model sheet: × (or back on Get More Models) and the centred title.

import React from "react";
import { Text, View } from "react-native";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import X from "lucide-react-native/icons/x";
import { Pressable } from "@/components/ui/Pressable";
import { useSheetMetrics } from "@/components/models/ModelRows";
import { useThemeColors } from "@/lib/theme/ThemeContext";

interface PickerHeadProps {
  title: string;
  // "back" on Get More Models, which is a page inside the sheet; "close" everywhere else.
  leading: "close" | "back";
  onLeading: () => void;
}
export function PickerHead({ title, leading, onLeading }: PickerHeadProps): React.ReactElement {
  const colors = useThemeColors();
  const m = useSheetMetrics();
  const Icon = leading === "back" ? ChevronLeft : X;
  return (
    <View className="flex-row items-center justify-between" style={{ minHeight: m.closeSize + 4, gap: 8 }}>
      <Pressable
        onPress={onLeading}
        accessibilityLabel={leading === "back" ? "Back" : "Close"}
        testID={leading === "back" ? "model-library-back" : "model-close"}
      >
        <View
          className="items-center justify-center rounded-full bg-fill-tertiary"
          style={{ width: m.closeSize, height: m.closeSize }}
        >
          <Icon size={leading === "back" ? 20 : 18} color={colors.labelSecondary} strokeWidth={2.2} />
        </View>
      </Pressable>
      <Text className="font-sans font-semibold text-headline text-foreground" numberOfLines={1}>
        {title}
      </Text>
      <View style={{ width: m.closeSize, height: m.closeSize }} />
    </View>
  );
}

export type PickerTab = "local" | "cloud";
