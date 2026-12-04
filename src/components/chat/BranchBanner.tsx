// "Branched from {title} ›" at the top of a branch's thread; opens the chat it was branched from.

import React from "react";
import { Text, View } from "react-native";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import GitBranch from "lucide-react-native/icons/git-branch";
import { Pressable } from "@/components/ui/Pressable";
import { componentLayout, strokeWidth } from "@/lib/design/tokens";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import type { ChatId } from "@/lib/types/ids";

export interface BranchBannerProps {
  parentId: ChatId;
  parentTitle: string;
  onOpenParent: (parentId: ChatId) => void;
}

// design: 20-conversation.html#Conversation · branched chat
export function BranchBanner({
  parentId,
  parentTitle,
  onOpenParent,
}: BranchBannerProps): React.ReactElement {
  const colors = useThemeColors();
  const isLarge = useIsLargeText();
  const handlePress = React.useCallback((): void => {
    onOpenParent(parentId);
  }, [onOpenParent, parentId]);
  return (
    // Sits in the thread like a turn, so the first turn keeps the thread's gap below it.
    <View className="px-4 items-center" style={{ paddingBottom: componentLayout.thread.turnGap }}>
      <Pressable
        onPress={handlePress}
        accessibilityLabel={`Branched from ${parentTitle}. Open the original chat.`}
        testID="branch-banner"
      >
        <View
          className="flex-row items-center justify-center"
          style={{ minHeight: componentLayout.branchBanner.height, gap: componentLayout.branchBanner.gap }}
        >
          <GitBranch
            size={componentLayout.branchBanner.icon}
            color={colors.labelSecondary}
            strokeWidth={strokeWidth.bold}
          />
          {/* One run of text, so a large text size wraps it under itself instead of pushing it off the screen. */}
          <Text className="shrink font-sans text-footnote text-label-secondary text-center" numberOfLines={isLarge ? 3 : 1}>
            {"Branched from "}
            <Text className="font-semibold text-foreground">{parentTitle}</Text>
          </Text>
          <ChevronRight
            size={componentLayout.branchBanner.icon}
            color={colors.labelSecondary}
            strokeWidth={strokeWidth.heavy}
          />
        </View>
      </Pressable>
    </View>
  );
}
