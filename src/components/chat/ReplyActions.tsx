// The icon row under a reply (design .q-icon-actions): Copy, Retry, Branch, Share. Icons only; an off icon is dimmed.

import React from "react";
import { View } from "react-native";
import Check from "lucide-react-native/icons/check";
import Copy from "lucide-react-native/icons/copy";
import GitBranch from "lucide-react-native/icons/git-branch";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import Share from "lucide-react-native/icons/share";
import { type LucideIcon } from "lucide-react-native";
import { Pressable } from "@/components/ui/Pressable";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import {
  componentLayout,
  iconSize,
  opacity,
  size,
} from "@/lib/design/tokens";

// The row sits this far left of the text edge so the first glyph lines up with it.
const ROW_PULL = -9;
const ACTION_STROKE = 1.75;
const ACTION_GAP = 2;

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

interface ActionProps {
  icon: LucideIcon;
  label: string;
  isOff?: boolean;
  isOn?: boolean;
  onPress: () => void;
  testID: string;
}

function Action({
  icon: Icon,
  label,
  isOff = false,
  isOn = false,
  onPress,
  testID,
}: ActionProps): React.ReactElement {
  const colors = useThemeColors();
  const isLarge = useIsLargeText();
  const ax = componentLayout.replyAx;
  return (
    <Pressable
      onPress={onPress}
      disabled={isOff}
      accessibilityLabel={label}
      testID={testID}
      className="items-center justify-center"
      style={{
        width: isLarge ? ax.actionBoxWidth : size.actionIconBoxWidth,
        height: isLarge ? ax.actionBoxHeight : size.actionIconBoxHeight,
        opacity: isOn ? 1 : isOff ? opacity.actionOff : opacity.actionIdle,
      }}
      hitSlop={size.actionIconHitSlop}
    >
      <Icon
        size={isLarge ? ax.actionIcon : iconSize.lg}
        color={isOn ? colors.primary : colors.label}
        strokeWidth={ACTION_STROKE}
      />
    </Pressable>
  );
}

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
  const isLarge = useIsLargeText();
  return (
    <View
      className="flex-row flex-wrap items-center"
      style={{
        gap: isLarge ? componentLayout.replyAx.actionGap : ACTION_GAP,
        marginLeft: ROW_PULL,
      }}
    >
      {hasCopy ? (
        <Action
          icon={isCopied ? Check : Copy}
          label={isCopied ? "Copied" : "Copy"}
          isOn={isCopied}
          onPress={onCopy}
          testID="assistant-action-copy"
        />
      ) : null}
      {hasRetry ? (
        <Action
          icon={RotateCw}
          label="Retry"
          isOff={isBusy}
          onPress={onRetry}
          testID="assistant-action-retry"
        />
      ) : null}
      {hasBranch ? (
        <Action
          icon={GitBranch}
          label="Branch"
          isOff={isBusy}
          onPress={onBranch}
          testID="assistant-action-branch"
        />
      ) : null}
      {hasShare ? (
        <Action
          icon={Share}
          label="Share"
          isOff={isBusy}
          onPress={onShare}
          testID="assistant-action-share"
        />
      ) : null}
    </View>
  );
}

export const ReplyActions = React.memo(ReplyActionsImpl);
