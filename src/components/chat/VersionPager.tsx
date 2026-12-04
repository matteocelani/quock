// The quiet "‹ 2 of 3 ›" under a reply that was retried: pages between the versions the row keeps.

import React from "react";
import { Text, View } from "react-native";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { Pressable } from "@/components/ui/Pressable";
import { componentLayout } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { versionPagerState } from "@/modules/chat/lib/messageVersions";

export interface VersionPagerProps {
  // Zero-based position of the version shown, and how many exist.
  index: number;
  total: number;
  onPrevious: () => void;
  onNext: () => void;
}

// design: 20-conversation.html#Conversation · retried
export function VersionPager({
  index,
  total,
  onPrevious,
  onNext,
}: VersionPagerProps): React.ReactElement | null {
  const colors = useThemeColors();
  const state = versionPagerState(index, total);
  if (!state.isVisible) return null;
  return (
    <View
      className="flex-row items-center self-start"
      style={{
        minHeight: componentLayout.versionPager.height,
        marginLeft: componentLayout.versionPager.offsetLeft,
        marginVertical: componentLayout.versionPager.offsetVertical,
      }}
      testID="version-pager"
    >
      <Pressable
        onPress={onPrevious}
        isDisabled={!state.canGoPrevious}
        accessibilityLabel="Previous version"
        testID="version-pager-previous"
        className="items-center justify-center"
        style={{
          width: componentLayout.versionPager.buttonWidth,
          height: componentLayout.versionPager.height,
          ...(state.canGoPrevious ? null : { opacity: componentLayout.versionPager.offOpacity }),
        }}
      >
        <ChevronLeft
          size={componentLayout.versionPager.icon}
          color={colors.labelSecondary}
          strokeWidth={componentLayout.versionPager.stroke}
        />
      </Pressable>
      <Text
        className="font-sans text-caption-1 font-medium text-label-secondary"
        style={{ fontVariant: ["tabular-nums"] }}
        accessibilityLabel={`Version ${state.label}`}
      >
        {state.label}
      </Text>
      <Pressable
        onPress={onNext}
        isDisabled={!state.canGoNext}
        accessibilityLabel="Next version"
        testID="version-pager-next"
        className="items-center justify-center"
        style={{
          width: componentLayout.versionPager.buttonWidth,
          height: componentLayout.versionPager.height,
          ...(state.canGoNext ? null : { opacity: componentLayout.versionPager.offOpacity }),
        }}
      >
        <ChevronRight
          size={componentLayout.versionPager.icon}
          color={colors.labelSecondary}
          strokeWidth={componentLayout.versionPager.stroke}
        />
      </Pressable>
    </View>
  );
}
