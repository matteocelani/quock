// "Branched from {title} ›" at the top of a branch's thread; opens the chat it was branched from.

import React from "react";
import { Text, View } from "react-native";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import GitBranch from "lucide-react-native/icons/git-branch";
import { Pressable } from "@/components/ui/Pressable";
import { componentLayout, size, strokeWidth } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import type { ChatId } from "@/lib/types/ids";

export interface BranchBannerProps {
  parentId: ChatId;
  parentTitle: string;
  onOpenParent: (parentId: ChatId) => void;
}

export function BranchBanner({
  parentId,
  parentTitle,
  onOpenParent,
}: BranchBannerProps): React.ReactElement {
  const colors = useThemeColors();
  const handlePress = React.useCallback((): void => {
    onOpenParent(parentId);
  }, [onOpenParent, parentId]);
  return (
    // Sits in the thread like a turn, so the first turn keeps the thread's gap below it.
    <View className="items-center" style={{ paddingBottom: componentLayout.thread.turnGap }}>
    <Pressable
      onPress={handlePress}
      accessibilityLabel={`Branched from ${parentTitle}. Open the original chat.`}
      testID="branch-banner"
    >
      <View
        className="flex-row items-center justify-center px-4"
        style={{ minHeight: size.branchBannerHeight, gap: size.branchBannerGap }}
      >
        <GitBranch
          size={size.branchBannerIcon}
          color={colors.labelSecondary}
          strokeWidth={strokeWidth.bold}
        />
        <Text className="font-sans text-footnote text-label-secondary">
          Branched from
        </Text>
        <Text
          className="shrink font-sans text-footnote font-semibold text-foreground"
          numberOfLines={1}
        >
          {parentTitle}
        </Text>
        <ChevronRight
          size={size.branchBannerIcon}
          color={colors.labelSecondary}
          strokeWidth={strokeWidth.heavy}
        />
      </View>
    </Pressable>
    </View>
  );
}
