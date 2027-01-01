// The window's toast, one line over the composer. It fades and never slides; its detail is cut before its action is.

import CircleCheck from "lucide-react-native/icons/circle-check";
import CircleX from "lucide-react-native/icons/circle-x";
import Info from "lucide-react-native/icons/info";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import React, { useEffect, useState } from "react";
import { AccessibilityInfo, View } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import type { WindowToasts } from "@/components/layout/ToastViewport";
import { MacButton } from "@/components/mac/MacButton";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { HStack } from "@/components/ui/HStack";
import { Icon, type IconProps } from "@/components/ui/Icon";
import { Text } from "@/components/ui/Text";
import { baseAnimationDurationMs } from "@/lib/design/motion";
import { macToast } from "@/lib/design/tokens/components/mac";
import { zLayer } from "@/lib/design/tokens/foundation";
import { useDevice } from "@/lib/device/DeviceProvider";
import { useFadeProgress } from "@/lib/hooks/useFadeProgress";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";
import type { ToastItem, ToastTone } from "@/lib/types/toast";

const GLYPHS: Record<ToastTone, IconProps["icon"]> = {
  info: Info,
  success: CircleCheck,
  warning: TriangleAlert,
  error: CircleX,
};

export interface MacToastsProps {
  toasts: WindowToasts;
  // False in a window that has no composer to stand over (Settings).
  isOverComposer?: boolean;
}

export function MacToasts({ toasts, isOverComposer = true }: MacToastsProps): React.ReactElement | null {
  const { current, onDismiss } = toasts;
  const { pane, column, metrics } = useDevice();
  const composerTop = useMacWindowStore((s) => (isOverComposer ? s.composerTop : 0));
  const isOverThread = useMacWindowStore((s) => s.isOverThread);
  // The last one stays drawn while it fades out.
  const [shown, setShown] = useState<ToastItem | undefined>(current);
  const progress = useFadeProgress(current !== undefined && current.id === shown?.id);
  const style = useAnimatedStyle(() => ({ opacity: progress.value }));
  useEffect(() => {
    if (current?.id === shown?.id) return undefined;
    if (shown === undefined) {
      setShown(current);
      return undefined;
    }
    const timer = setTimeout(() => setShown(current), baseAnimationDurationMs);
    return (): void => clearTimeout(timer);
  }, [current, shown]);
  useEffect(() => {
    if (current === undefined) return;
    const spoken = [current.title, current.description, current.action?.label].filter((part) => part !== undefined);
    AccessibilityInfo.announceForAccessibility(spoken.join(". "));
  }, [current]);
  if (shown === undefined) return null;
  const { action, description } = shown;
  const maxWidth = Math.min(metrics.toastMax ?? pane.width, pane.width - metrics.margin * 2);
  // The last reply's actions sit on the same line, at the column's leading edge.
  const isBesideActions = composerTop > 0 && isOverThread;
  return (
    <View
      pointerEvents="box-none"
      className="absolute flex-row"
      style={{
        left: isBesideActions ? column.x : pane.x,
        width: isBesideActions ? column.width : pane.width,
        bottom: composerTop + macToast.above,
        zIndex: zLayer.toast,
      }}
    >
      <View pointerEvents="none" className={isBesideActions ? "shrink-0 grow" : "flex-1"} style={isBesideActions ? { flexBasis: macToast.actions } : undefined} />
      <Animated.View className="shrink" style={[{ maxWidth }, style]}>
        <GlassOrb variant="thick" borderRadius={macToast.height / 2}>
          <HStack
            style={{
              height: macToast.height,
              gap: macToast.gap,
              paddingLeft: macToast.padLeft,
              paddingRight: macToast.padRight,
            }}
          >
            <Icon icon={GLYPHS[shown.tone]} size={macToast.glyph} tone="muted" />
            <Text weight="medium" numberOfLines={1} className="shrink">
              {shown.title}
            </Text>
            {description !== undefined ? (
              <Text tone="muted" numberOfLines={1} style={{ flexShrink: macToast.yields }}>
                {description}
              </Text>
            ) : null}
            {action !== undefined ? (
              <MacButton
                variant="link"
                size="lg"
                label={action.label}
                onPress={(): void => {
                  action.onPress();
                  onDismiss(shown.id);
                }}
              />
            ) : null}
          </HStack>
        </GlassOrb>
      </Animated.View>
      {/* As wide as the other side, so the toast stands in the middle, until a long one needs the room. */}
      <View
        pointerEvents="none"
        className="grow"
        style={{ flexBasis: isBesideActions ? macToast.actions : 0, flexShrink: macToast.yields }}
      />
    </View>
  );
}
