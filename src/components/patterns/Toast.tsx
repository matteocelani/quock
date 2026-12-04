// The toast capsule: a full-width glass capsule with the tone icon, title, optional body and a trailing action.
// ToastViewport (src/components/layout/) places the queued one on screen.

import AlertTriangle from "lucide-react-native/icons/triangle-alert";
import BellRing from "lucide-react-native/icons/bell-ring";
import CircleCheck from "lucide-react-native/icons/circle-check";
import Info from "lucide-react-native/icons/info";
import XCircle from "lucide-react-native/icons/circle-x";
import { type LucideIcon } from "lucide-react-native";
import React from "react";
import { Text, View } from "react-native";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, strokeWidth } from "@/lib/design/tokens";
import { Button } from "@/components/ui/Button";
import { GlassOrb } from "@/components/ui/GlassOrb";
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
  const isStacked = useIsLargeText();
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
          <View className="flex-row items-start" style={{ gap: S.headGap }}>
            <View style={{ paddingTop: S.iconTop }}>
              <ToneIcon size={S.iconSize} color={toneColor} strokeWidth={strokeWidth.heavy} />
            </View>
            <Text className="flex-1 font-sans font-semibold text-subhead text-foreground">{title}</Text>
          </View>
          {description !== undefined ? (
            <Text className="font-sans text-footnote text-label-secondary">{description}</Text>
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
      <View
        className="flex-row items-center"
        style={{
          minHeight: T.minHeight,
          gap: T.gap,
          paddingLeft: T.padLeft,
          paddingRight: hasAction ? T.padRight : T.padRightBare,
          paddingVertical: padY,
        }}
      >
        <ToneIcon size={T.iconSize} color={toneColor} strokeWidth={strokeWidth.heavy} />
        <View className="flex-1" style={{ gap: T.textGap }}>
          <Text className="font-sans font-semibold text-subhead text-foreground">{title}</Text>
          {description !== undefined ? (
            <Text className="font-sans text-footnote text-label-secondary" numberOfLines={2}>
              {description}
            </Text>
          ) : null}
        </View>
        {hasAction ? (
          <Button variant="secondary" size="sm" onPress={onAction}>
            {actionLabel}
          </Button>
        ) : null}
      </View>
    </GlassOrb>
  );
}
