// The failure card under a turn (design .q-notice): a red glyph disc, what happened in label colours, and the way out.

import React from "react";
import { StyleSheet, Text, View } from "react-native";
import CircleAlert from "lucide-react-native/icons/circle-alert";
import Gauge from "lucide-react-native/icons/gauge";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import WifiOff from "lucide-react-native/icons/wifi-off";
import { type LucideIcon } from "lucide-react-native";
import { Button } from "@/components/ui/Button";
import {
  getReplyNotice,
  type ReplyNoticeIcon,
} from "@/components/chat/replyCopy";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, iconSize, strokeWidth } from "@/lib/design/tokens";
import type { MessageErrorCode } from "@/lib/db/types";

const ICONS: Record<ReplyNoticeIcon, LucideIcon> = {
  "wifi-off": WifiOff,
  gauge: Gauge,
  "circle-alert": CircleAlert,
};

export interface ReplyNoticeProps {
  code: MessageErrorCode | null;
  onTryAgain?: () => void;
}

function ReplyNoticeImpl({
  code,
  onTryAgain,
}: ReplyNoticeProps): React.ReactElement {
  const colors = useThemeColors();
  const copy = getReplyNotice(code);
  const IconComponent = ICONS[copy.icon];
  const layout = componentLayout.replyNotice;
  return (
    <View
      testID="reply-notice"
      accessibilityRole="alert"
      className="bg-card py-3 pl-3.5 pr-3"
      style={{
        borderRadius: layout.radius,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.separator,
        gap: 12,
      }}
    >
      <View className="flex-row items-start gap-2.5">
        <View
          className="items-center justify-center rounded-full bg-fill-tertiary"
          style={{ width: layout.iconCircle, height: layout.iconCircle }}
        >
          <IconComponent
            size={iconSize.lg}
            color={colors.destructive}
            strokeWidth={strokeWidth.bold}
          />
        </View>
        <View className="flex-1 gap-0.5 pt-1.5">
          <Text className="font-sans text-subhead font-semibold text-foreground">
            {copy.title}
          </Text>
          <Text className="font-sans text-footnote text-label-secondary">
            {copy.detail}
          </Text>
        </View>
      </View>
      {onTryAgain !== undefined ? (
        <View
          className="flex-row flex-wrap items-center gap-2"
          style={{ paddingLeft: layout.actionInset }}
        >
          <Button variant="secondary" size="md" onPress={onTryAgain}>
            <RotateCw size={iconSize.md} color={colors.label} />
            <Text className="ml-1.5 font-sans font-semibold text-subhead text-label">
              Try Again
            </Text>
          </Button>
        </View>
      ) : null}
    </View>
  );
}

export const ReplyNotice = React.memo(ReplyNoticeImpl);
