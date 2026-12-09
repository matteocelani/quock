// Message container — user (right-aligned bubble), assistant (edge-to-edge), tool (pill). Memoized so streams don't repaint siblings.

import React from "react";
import { View } from "react-native";
import { UserMessageMenu, type UserMessageMenuProps } from "@/components/chat/UserMessageMenu";
import { componentLayout } from "@/lib/design/tokens";
import { useLayoutMetrics } from "@/lib/device/DeviceProvider";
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

const BUBBLE = componentLayout.userBubble;

// No entrance animation — FlashList recycles cells, so a mount-driven pop would shimmer on every scroll-back.
function MessageBubbleImpl({
  role,
  children,
  isEditing = false,
  menu,
}: MessageBubbleProps): React.ReactElement {
  const colors = useThemeColors();
  // 300 on iPhone, 480 on regular width, 370 on Mac (DESIGN.md › Structure).
  const { bubbleMax } = useLayoutMetrics();
  if (role === "user") {
    const bubble = (
      <View
        className="bg-fill-secondary"
        style={[
          { maxWidth: bubbleMax, borderRadius: BUBBLE.radius, paddingHorizontal: BUBBLE.padX, paddingVertical: BUBBLE.padY },
          isEditing
            ? {
                borderWidth: BUBBLE.editRing,
                borderColor: colors.primary,
                paddingHorizontal: BUBBLE.padX - BUBBLE.editRing,
                paddingVertical: BUBBLE.padY - BUBBLE.editRing,
              }
            : null,
        ]}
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
