// The icon row under a reply (design .q-icon-actions): Copy, Retry, Branch, Share. Icons only; an off icon is dimmed.
// MessageAction is the one icon box both message rows use, so a user turn's Copy and Edit match a reply's.

import React from "react";
import Check from "lucide-react-native/icons/check";
import Copy from "lucide-react-native/icons/copy";
import GitBranch from "lucide-react-native/icons/git-branch";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import Share from "lucide-react-native/icons/share";
import { type LucideIcon } from "lucide-react-native";
import { HStack } from "@/components/ui/HStack";
import { Pressable } from "@/components/ui/Pressable";
import { useTextScale } from "@/lib/device/textScale";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import {
  componentLayout,
  opacity,
} from "@/lib/design/tokens";

export interface ReplyActionsProps {
  // Which icons the reply offers; a cut-off reply drops Retry while Continue is on offer, and one with no text drops all of them.
  hasCopy: boolean;
  hasRetry: boolean;
  hasBranch: boolean;
  hasShare: boolean;
  // Retry, Branch and Share stay dim while any reply of the chat is still being written.
  isBusy: boolean;
  // Copy reads as a check for a moment after it ran.
  isCopied: boolean;
  onCopy: () => void;
  onRetry: () => void;
  onBranch: () => void;
  onShare: () => void;
}

export interface MessageActionProps {
  icon: LucideIcon;
  label: string;
  isDisabled?: boolean;
  isOn?: boolean;
  onPress: () => void;
  testID: string;
}

export function MessageAction({
  icon: Icon,
  label,
  isDisabled = false,
  isOn = false,
  onPress,
  testID,
}: MessageActionProps): React.ReactElement {
  const colors = useThemeColors();
  const { isLarge } = useTextScale();
  const actions = componentLayout.messageActions;
  return (
    <Pressable
      onPress={onPress}
      isDisabled={isDisabled}
      isIconAction
      accessibilityLabel={label}
      testID={testID}
      className="items-center justify-center"
      style={{
        width: isLarge ? actions.ax.boxWidth : actions.boxWidth,
        height: isLarge ? actions.ax.boxHeight : actions.boxHeight,
        opacity: isOn || isDisabled ? 1 : opacity.actionIdle,
      }}
      hitSlop={actions.hitSlop}
    >
      <Icon
        size={isLarge ? actions.ax.icon : actions.icon}
        color={isOn ? colors.primary : colors.foreground}
        strokeWidth={actions.stroke}
      />
    </Pressable>
  );
}

// design: 20-conversation.html#Conversation · complete · AX3
function ReplyActionsImpl({
  hasCopy,
  hasRetry,
  hasBranch,
  hasShare,
  isBusy,
  isCopied,
  onCopy,
  onRetry,
  onBranch,
  onShare,
}: ReplyActionsProps): React.ReactElement {
  const { isLarge } = useTextScale();
  return (
    <HStack
      gap={isLarge ? componentLayout.messageActions.ax.gap : componentLayout.messageActions.gap}
      isWrapping
      style={{ marginLeft: componentLayout.messageActions.pull }}
    >
      {hasCopy ? (
        <MessageAction
          icon={isCopied ? Check : Copy}
          label={isCopied ? "Copied" : "Copy"}
          isOn={isCopied}
          onPress={onCopy}
          testID="assistant-action-copy"
        />
      ) : null}
      {hasRetry ? (
        <MessageAction
          icon={RotateCw}
          label="Retry"
          isDisabled={isBusy}
          onPress={onRetry}
          testID="assistant-action-retry"
        />
      ) : null}
      {hasBranch ? (
        <MessageAction
          icon={GitBranch}
          label="Branch"
          isDisabled={isBusy}
          onPress={onBranch}
          testID="assistant-action-branch"
        />
      ) : null}
      {hasShare ? (
        <MessageAction
          icon={Share}
          label="Share"
          isDisabled={isBusy}
          onPress={onShare}
          testID="assistant-action-share"
        />
      ) : null}
    </HStack>
  );
}

export const ReplyActions = React.memo(ReplyActionsImpl);
