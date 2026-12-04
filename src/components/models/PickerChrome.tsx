// The head of the model sheet: × (or back on Get More Models) and the centred title.

import React from "react";
import { Text, View } from "react-native";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import X from "lucide-react-native/icons/x";
import { IconButton, useIconCircleSize } from "@/components/ui/IconButton";
import { iconSize } from "@/lib/design/tokens";

interface PickerHeadProps {
  title: string;
  // "back" on Get More Models, which is a page inside the sheet; "close" everywhere else.
  leading: "close" | "back";
  onLeading: () => void;
}
export function PickerHead({ title, leading, onLeading }: PickerHeadProps): React.ReactElement {
  const isBack = leading === "back";
  const circle = useIconCircleSize();
  return (
    <View className="flex-row items-center justify-between" style={{ minHeight: circle + 4, gap: 8 }}>
      <IconButton
        variant="circle"
        icon={isBack ? ChevronLeft : X}
        // The chevron draws a step larger than the × (20 against 18), as the frames do.
        {...(isBack ? { size: iconSize.xl } : {})}
        onPress={onLeading}
        accessibilityLabel={isBack ? "Back" : "Close"}
        testID={isBack ? "model-library-back" : "model-close"}
      />
      <Text className="font-sans font-semibold text-headline text-foreground" numberOfLines={1}>
        {title}
      </Text>
      <View style={{ width: circle, height: circle }} />
    </View>
  );
}

export type PickerTab = "local" | "cloud";
