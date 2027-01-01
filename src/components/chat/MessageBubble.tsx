// Message container — user (right-aligned bubble), assistant (edge-to-edge), tool (pill). Memoized so streams don't repaint siblings.

import React from "react";
import { View, type ViewStyle } from "react-native";
import { UserMessageMenu, type UserMessageMenuProps } from "@/components/chat/UserMessageMenu";
import { componentLayout } from "@/lib/design/tokens";
import { macThread } from "@/lib/design/tokens/components/macThread";
import { useLayoutMetrics } from "@/lib/device/DeviceProvider";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import { grow, useReadingScale } from "@/lib/device/readingScale";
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

// design: 20-conversation.mac.html#Mac · Conversation · editing
// The ring of a bubble being edited: inside its padding, and around it on the Mac.
function editRing(color: string, padX: number, padY: number): ViewStyle {
  if (IS_MAC_BUILD) return { boxShadow: `0 0 0 ${macThread.editRing}px ${color}` };
  const width = BUBBLE.editRing;
  return { borderWidth: width, borderColor: color, paddingHorizontal: padX - width, paddingVertical: padY - width };
}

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
  const scale = useReadingScale();
  const padX = grow(BUBBLE.padX, scale, macThread.boxGrowth);
  const padY = grow(BUBBLE.padY, scale, macThread.boxGrowth);
  if (role === "user") {
    const bubble = (
      <View
        className="bg-fill-secondary"
        style={[
          { maxWidth: bubbleMax, borderRadius: grow(BUBBLE.radius, scale, macThread.boxGrowth), paddingHorizontal: padX, paddingVertical: padY },
          isEditing ? editRing(colors.primary, padX, padY) : null,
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
    <View className="px-4" style={{ gap: grow(componentLayout.thread.partGap, scale), paddingBottom: grow(componentLayout.thread.turnGap, scale, macThread.turnGrowth) }}>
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
