// The failure card under a turn (design .q-notice): a red glyph disc, what happened in label colours, and the way out.

import React from "react";
import { StyleSheet, Text, View } from "react-native";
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
import {
  getReplyNotice,
  type ReplyNoticeAction,
  type ReplyNoticeContext,
  type ReplyNoticeIcon,
} from "@/components/chat/replyCopy";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, strokeWidth } from "@/lib/design/tokens";
import type { MessageErrorCode } from "@/lib/db/types";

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
  useOnDevice: "Use a Model on This iPhone",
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
  const layout = componentLayout.replyNotice;
  const body = componentLayout.replyNoticeBody;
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
      <View className="flex-row items-start" style={{ gap: body.glyphGap }}>
        <View
          className="items-center justify-center rounded-full bg-fill-tertiary"
          style={{ width: layout.iconCircle, height: layout.iconCircle }}
        >
          <IconComponent
            size={body.glyph}
            color={colors.destructive}
            strokeWidth={strokeWidth.bold}
          />
        </View>
        <View className="flex-1" style={{ gap: body.textGap, paddingTop: body.textTop }}>
          <Text className="font-sans text-subhead font-semibold text-foreground">
            {copy.title}
          </Text>
          <Text className="font-sans text-footnote text-label-secondary">
            {copy.detail}
          </Text>
        </View>
      </View>
      {actions.length > 0 ? (
        <View
          className="flex-row flex-wrap items-center"
          style={{ paddingLeft: layout.actionInset, gap: body.actionGap }}
        >
          {actions.map((action) => {
            const ActionIcon = ACTION_ICONS[action];
            const isPrimary = action === "useOnDevice";
            return (
              <Button
                key={action}
                variant={isPrimary ? "primary" : "secondary"}
                size="md"
                onPress={handlers[action] as () => void}
              >
                {ActionIcon !== undefined ? (
                  <ActionIcon
                    size={body.actionIcon}
                    color={colors.label}
                    strokeWidth={strokeWidth.heavy}
                  />
                ) : null}
                <Text
                  className={
                    isPrimary
                      ? "font-sans font-semibold text-subhead text-primary-foreground"
                      : "font-sans font-semibold text-subhead text-label"
                  }
                  style={ActionIcon !== undefined ? { marginLeft: layout.actionIconGap } : undefined}
                >
                  {ACTION_LABELS[action]}
                </Text>
              </Button>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

export const ReplyNotice = React.memo(ReplyNoticeImpl);
