// Message container — user (right-aligned bubble), assistant (edge-to-edge), tool (pill). Memoized so streams don't repaint siblings.

import React from "react";
import { View } from "react-native";
import { UserMessageMenu, type UserMessageMenuProps } from "@/components/global/UserMessageMenu";
import { componentLayout } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export interface MessageBubbleProps {
  role: "user" | "assistant" | "tool";
  children: React.ReactNode;
  isStreaming?: boolean;
  // A user bubble ringed in accent while its text is being edited in the composer.
  isEditing?: boolean;
  // The long-press menu (Copy, Edit, Share…) around a user bubble; the native module draws it.
  menu?: Omit<UserMessageMenuProps, "children">;
}

// No entrance animation — FlashList recycles cells, so a mount-driven pop would shimmer on every scroll-back.
function MessageBubbleImpl({
  role,
  children,
  isEditing = false,
  menu,
}: MessageBubbleProps): React.ReactElement {
  const colors = useThemeColors();
  if (role === "user") {
    const bubble = (
      <View
        className="bg-fill-secondary"
        // Design: 300pt cap, 22pt corners, 11/16 padding. The edit ring takes 2pt of the padding so the bubble does not grow.
        // Wrapped in the menu, the cap moves to the wrapper so the lifted preview hugs the bubble.
        style={[{ maxWidth: 300, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 11 }, isEditing ? { borderWidth: 2, borderColor: colors.primary, paddingHorizontal: 14, paddingVertical: 9 } : null]}
      >
        {children}
      </View>
    );
    return (
      <View className="px-4 items-end">
        {menu === undefined ? bubble : <UserMessageMenu {...menu}>{bubble}</UserMessageMenu>}
      </View>
    );
  }
  if (role === "tool") {
    return (
      <View className="px-4 py-2">
        <View className="bg-fill-secondary rounded-full px-3 py-2">
          {children}
        </View>
      </View>
    );
  }
  // The design stacks a reply's parts 12pt apart; the gap to the next turn is the reply's own.
  return (
    <View className="px-4" style={{ gap: componentLayout.thread.partGap, paddingBottom: componentLayout.thread.turnGap }}>
      {children}
    </View>
  );
}

function areEqual(prev: MessageBubbleProps, next: MessageBubbleProps): boolean {
  return (
    prev.children === next.children &&
    prev.isStreaming === next.isStreaming &&
    prev.isEditing === next.isEditing &&
    prev.menu === next.menu &&
    prev.role === next.role
  );
}

export const MessageBubble = React.memo(MessageBubbleImpl, areEqual);
