// "Branched from {title} ›" at the top of a branch's thread; opens the chat it was branched from.

import React from "react";
import { View } from "react-native";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import GitBranch from "lucide-react-native/icons/git-branch";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { Text } from "@/components/ui/Text";
import { useTextScale } from "@/lib/device/textScale";
import { componentLayout } from "@/lib/design/tokens";
import { macThread } from "@/lib/design/tokens/components/macThread";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import type { ChatId } from "@/lib/types/ids";

// At accessibility sizes the title wraps instead of truncating, up to this many lines.
const AX_MAX_LINES = 3;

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
  const { isLarge } = useTextScale();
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
        <HStack
          align="center"
          justify="center"
          style={{ minHeight: componentLayout.branchBanner.height, gap: componentLayout.branchBanner.gap }}
        >
          <Icon icon={GitBranch} size={IS_MAC_BUILD ? macThread.glyph : componentLayout.branchBanner.icon} stroke="bold" tone="muted" />
          {/* One run of text, so a large text size wraps it under itself instead of pushing it off the screen. */}
          <Text variant={IS_MAC_BUILD ? "callout" : "footnote"} tone="muted" className="shrink text-center" numberOfLines={isLarge ? AX_MAX_LINES : 1}>
            {"Branched from "}
            <Text weight="semibold" tone="default">{parentTitle}</Text>
          </Text>
          <Icon icon={ChevronRight} size={IS_MAC_BUILD ? macThread.thinking.chevron : componentLayout.branchBanner.icon} stroke={IS_MAC_BUILD ? "max" : "heavy"} tone="muted" />
        </HStack>
      </Pressable>
    </View>
  );
}
