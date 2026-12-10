// The toast capsule: a full-width glass capsule with the tone icon, title, optional body and a trailing action.
// ToastViewport (src/components/layout/) places the queued one on screen.

import AlertTriangle from "lucide-react-native/icons/triangle-alert";
import BellRing from "lucide-react-native/icons/bell-ring";
import CircleCheck from "lucide-react-native/icons/circle-check";
import Info from "lucide-react-native/icons/info";
import XCircle from "lucide-react-native/icons/circle-x";
import { type LucideIcon } from "lucide-react-native";
import React from "react";
import { View } from "react-native";
import { useTextScale } from "@/lib/device/textScale";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout } from "@/lib/design/tokens";
import { Button } from "@/components/ui/Button";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Text } from "@/components/ui/Text";
import type { ToastGlyph, ToastTone } from "@/lib/types/toast";

const T = componentLayout.toast;

const TONE_ICON: Record<ToastTone, LucideIcon> = {
  info: Info,
  success: CircleCheck,
  warning: AlertTriangle,
  error: XCircle,
};

const GLYPH_ICON: Record<ToastGlyph, LucideIcon> = {
  bellRing: BellRing,
};

export interface ToastCapsuleProps {
  tone: ToastTone;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: ToastGlyph;
}

// The capsule alone, so the catalog preview can lay every toast out at once. At accessibility sizes it stacks: icon and
// title, then the body, then the action as a full-width button.
// design: 00-components.html#Components · Toasts and notices
export function ToastCapsule({
  tone,
  title,
  description,
  actionLabel,
  onAction,
  icon,
}: ToastCapsuleProps): React.ReactElement {
  const colors = useThemeColors();
  const { isLarge: isStacked } = useTextScale();
  const toneColor =
    tone === "success"
      ? colors.green
      : tone === "error"
        ? colors.destructive
        : tone === "warning"
          ? colors.orange
          : colors.blue;
  const ToneIcon = icon !== undefined ? GLYPH_ICON[icon] : TONE_ICON[tone];
  const hasAction = actionLabel !== undefined;
  if (isStacked) {
    const S = T.stacked;
    return (
      <GlassOrb variant="regular" borderRadius={S.radius}>
        <View style={{ gap: S.gap, paddingTop: S.padTop, paddingRight: S.padRight, paddingBottom: S.padBottom, paddingLeft: S.padLeft }}>
          <HStack align="start" style={{ gap: S.headGap }}>
            <View style={{ paddingTop: S.iconTop }}>
              <Icon icon={ToneIcon} size={S.iconSize} color={toneColor} stroke="heavy" />
            </View>
            <Text variant="subhead" weight="semibold" className="flex-1">
              {title}
            </Text>
          </HStack>
          {description !== undefined ? (
            <Text variant="footnote" tone="muted">
              {description}
            </Text>
          ) : null}
          {hasAction ? (
            <Button variant="secondary" size="lg" isFullWidth onPress={onAction}>
              {actionLabel}
            </Button>
          ) : null}
        </View>
      </GlassOrb>
    );
  }
  const padY = description !== undefined ? T.padY : T.padRight;
  return (
    <GlassOrb variant="regular" borderRadius={999} style={{ minHeight: T.minHeight }}>
      <HStack
        style={{
          minHeight: T.minHeight,
          gap: T.gap,
          paddingLeft: T.padLeft,
          paddingRight: hasAction ? T.padRight : T.padRightBare,
          paddingVertical: padY,
        }}
      >
        <Icon icon={ToneIcon} size={T.iconSize} color={toneColor} stroke="heavy" />
        <View className="flex-1" style={{ gap: T.textGap }}>
          <Text variant="subhead" weight="semibold">
            {title}
          </Text>
          {description !== undefined ? (
            <Text variant="footnote" tone="muted" numberOfLines={2}>
              {description}
            </Text>
          ) : null}
        </View>
        {hasAction ? (
          <Button variant="secondary" size="sm" onPress={onAction}>
            {actionLabel}
          </Button>
        ) : null}
      </HStack>
    </GlassOrb>
  );
}
