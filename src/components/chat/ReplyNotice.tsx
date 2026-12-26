// The failure card under a turn (design .q-notice): a red glyph disc, what happened in label colours, and the way out.

import React from "react";
import { StyleSheet, View } from "react-native";
import Ban from "lucide-react-native/icons/ban";
import CircleAlert from "lucide-react-native/icons/circle-alert";
import Gauge from "lucide-react-native/icons/gauge";
import GitBranch from "lucide-react-native/icons/git-branch";
import Hourglass from "lucide-react-native/icons/hourglass";
import MessageSquareWarning from "lucide-react-native/icons/message-square-warning";
import Pencil from "lucide-react-native/icons/pencil";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import SquarePen from "lucide-react-native/icons/square-pen";
import WifiOff from "lucide-react-native/icons/wifi-off";
import { type LucideIcon } from "lucide-react-native";
import { Button } from "@/components/ui/Button";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Text } from "@/components/ui/Text";
import {
  getReplyNotice,
  type ReplyNoticeAction,
  type ReplyNoticeContext,
  type ReplyNoticeIcon,
} from "@/components/chat/replyCopy";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout } from "@/lib/design/tokens";
import type { MessageErrorCode } from "@/lib/db/types";
import { deviceNoun } from "@/lib/device/idiom";

const ICONS: Record<ReplyNoticeIcon, LucideIcon> = {
  "wifi-off": WifiOff,
  gauge: Gauge,
  "circle-alert": CircleAlert,
  hourglass: Hourglass,
  "message-square-warning": MessageSquareWarning,
  ban: Ban,
};
const ACTION_ICONS: Partial<Record<ReplyNoticeAction, LucideIcon>> = {
  tryAgain: RotateCw,
  branch: GitBranch,
  newChat: SquarePen,
  editMessage: Pencil,
};
const ACTION_LABELS: Record<ReplyNoticeAction, string> = {
  tryAgain: "Try Again",
  branch: "Branch",
  newChat: "New Chat",
  editMessage: "Edit Message",
  manageModels: "Manage Models",
  useOnDevice: `Use a Model on This ${deviceNoun()}`,
};

export interface ReplyNoticeProps extends ReplyNoticeContext {
  code: MessageErrorCode | null;
  // An action with no handler is not offered, so a card never shows a button that does nothing.
  handlers: Partial<Record<ReplyNoticeAction, () => void>>;
}

function ReplyNoticeImpl({
  code,
  handlers,
  ...context
}: ReplyNoticeProps): React.ReactElement {
  const colors = useThemeColors();
  const copy = getReplyNotice(code, context);
  const IconComponent = ICONS[copy.icon];
  const layout = componentLayout.notice;
  const body = componentLayout.notice.body;
  const actions = copy.actions.filter((action) => handlers[action] !== undefined);
  return (
    <View
      testID="reply-notice"
      accessibilityRole="alert"
      className="bg-card"
      style={{
        borderRadius: layout.radius,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.separator,
        paddingVertical: body.padY,
        paddingLeft: body.padLeft,
        paddingRight: body.padRight,
        gap: body.gap,
      }}
    >
      <HStack gap={body.glyphGap} align="start">
        <View
          className="items-center justify-center rounded-full bg-fill-tertiary"
          style={{ width: layout.iconCircle, height: layout.iconCircle }}
        >
          <Icon icon={IconComponent} size={body.glyph} tone="destructive" />
        </View>
        <View className="flex-1" style={{ gap: body.textGap, paddingTop: body.textTop }}>
          <Text variant="subhead" weight="semibold">
            {copy.title}
          </Text>
          <Text variant="footnote" tone="muted">
            {copy.detail}
          </Text>
        </View>
      </HStack>
      {actions.length > 0 ? (
        <HStack gap={body.actionGap} isWrapping style={{ paddingLeft: layout.actionInset }}>
          {actions.map((action) => {
            const ActionIcon = ACTION_ICONS[action];
            const isPrimary = action === "useOnDevice";
            return (
              <Button
                key={action}
                variant={isPrimary ? "primary" : "secondary"}
                size="sm"
                icon={ActionIcon}
                onPress={handlers[action] as () => void}
              >
                {ACTION_LABELS[action]}
              </Button>
            );
          })}
        </HStack>
      ) : null}
    </View>
  );
}

export const ReplyNotice = React.memo(ReplyNoticeImpl);
