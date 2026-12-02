// Message container — user (right-aligned bubble), assistant (edge-to-edge), tool (pill). Memoized so streams don't repaint siblings.

import React from "react";
import { View } from "react-native";
import { UserMessageMenu, type UserMessageMenuProps } from "@/components/global/UserMessageMenu";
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
        className="bg-fill-secondary rounded-3xl px-4 py-2.5"
        // Tailwind has no fractional max-width tokens; inline literal keeps the 80% cap rendering correctly on RN.
        // The ring takes 2pt of the padding so the bubble does not grow when it appears.
        style={[menu === undefined ? { maxWidth: "80%" } : null, isEditing ? { borderWidth: 2, borderColor: colors.primary, paddingHorizontal: 14, paddingVertical: 8 } : null]}
      >
        {children}
      </View>
    );
    return (
      <View className="px-4 py-2 items-end">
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
  // The design stacks a reply's parts 12pt apart.
  return <View className="px-4 py-3 gap-3">{children}</View>;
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
