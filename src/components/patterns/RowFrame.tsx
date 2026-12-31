// The shared row surface: leading, body, value and trailing slots, with separators and press behaviour owned by its
// preset. A swipe slot wraps the row without moving the ref used to anchor its menu.

import React, { type ReactNode } from "react";
import {
  StyleSheet,
  View,
  type AccessibilityRole,
  type AccessibilityState,
  type AccessibilityValue,
} from "react-native";
import { RowSurface } from "@/components/patterns/RowSurface";
import {
  frameMetrics,
  type RowFramePreset,
  type RowFrameSeparator,
  type RowFrameSize,
} from "@/components/patterns/rowFrameMetrics";
import { HStack } from "@/components/ui/HStack";
import { Pressable } from "@/components/ui/Pressable";
import { useTextScale } from "@/lib/device/textScale";
import { HAIRLINE_ROOM, useSheetMetrics } from "@/lib/design/sheetMetrics";
import { componentLayout } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export interface RowFrameProps {
  preset?: RowFramePreset;
  size?: RowFrameSize;
  leading?: ReactNode;
  body: ReactNode;
  value?: ReactNode;
  trailing?: ReactNode;
  swipe?: (row: React.ReactElement) => React.ReactElement;
  separator?: RowFrameSeparator;
  isSelected?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  isAccessible?: boolean;
  lines?: 1 | 2;
  isInset?: boolean;
  testID?: string;
  accessibilityLabel?: string;
  accessibilityRole?: AccessibilityRole;
  accessibilityState?: AccessibilityState;
  accessibilityValue?: AccessibilityValue;
  ref?: React.Ref<View>;
}

const L = componentLayout.listSection;
const D = componentLayout.drawer;
const MP = componentLayout.modelPicker;

export function RowFrame({
  preset = "list",
  size = "md",
  leading,
  body,
  value,
  trailing,
  swipe,
  separator = "none",
  isSelected,
  onPress,
  onLongPress,
  isAccessible = false,
  lines = 1,
  isInset = true,
  testID,
  accessibilityLabel,
  accessibilityRole = "button",
  accessibilityState,
  accessibilityValue,
  ref,
}: RowFrameProps): React.ReactElement {
  const colors = useThemeColors();
  const { isLarge } = useTextScale();
  const model = useSheetMetrics();
  const state =
    isSelected === undefined
      ? accessibilityState
      : { selected: isSelected, ...accessibilityState };
  const separatorNode =
    separator === "full" ? (
      <View
        pointerEvents="none"
        className="absolute left-0 right-0 top-0"
        style={{ height: L.stroke, backgroundColor: colors.separator }}
      />
    ) : null;
  const hasHighlight =
    preset === "list" ||
    preset === "card" ||
    preset === "fact" ||
    preset === "sheet";
  const renderSurface = (
    content: React.ReactElement,
    isPressable: boolean,
  ): React.ReactElement => (
    <RowSurface
      ref={ref}
      separator={separatorNode}
      hasHighlight={hasHighlight}
      isPressable={isPressable}
      isAccessible={isAccessible}
      onPress={onPress}
      onLongPress={onLongPress}
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={accessibilityValue}
      accessibilityRole={accessibilityRole}
      accessibilityState={state}
    >
      {content}
    </RowSurface>
  );
  const finish = (row: React.ReactElement): React.ReactElement => {
    const swiped = swipe?.(row) ?? row;
    return preset === "drawer" && isInset ? (
      <View style={{ marginHorizontal: D.rowInset }}>{swiped}</View>
    ) : (
      swiped
    );
  };

  if (preset === "notice") {
    const N = componentLayout.notice;
    return finish(
      <HStack
        ref={ref}
        align="start"
        className="bg-card"
        style={{
          gap: N.body.glyphGap,
          paddingVertical: N.body.padY,
          paddingLeft: N.body.padLeft,
          paddingRight: N.body.padRight,
          borderRadius: N.radius,
          borderWidth: L.stroke,
          borderColor: colors.separator,
        }}
        accessible
        accessibilityLabel={accessibilityLabel}
        testID={testID}
      >
        {leading}
        {body}
      </HStack>,
    );
  }

  if (preset === "drawer" || preset === "chat") {
    const padY = lines === 2 ? D.searchRowPadY : undefined;
    const content = (
      <View
        ref={onPress === undefined ? ref : undefined}
        className="justify-center"
        style={{
          minHeight: D.rowMinHeight,
          paddingHorizontal: D.rowPadX,
          paddingVertical: padY,
        }}
      >
        {body}
      </View>
    );
    if (onPress === undefined) return finish(content);
    return finish(
      <Pressable
        ref={ref}
        onPress={onPress}
        onLongPress={onLongPress}
        accessibilityLabel={accessibilityLabel}
        accessibilityState={state}
        accessibilityValue={accessibilityValue}
        accessibilityRole={accessibilityRole}
        testID={testID}
      >
        {content}
      </Pressable>,
    );
  }

  if (preset === "model") {
    const hasInsetSeparator = separator === "inset-to-text";
    return finish(
      renderSurface(
        <HStack
          gap={model.rowGap}
          align={isLarge ? "start" : "center"}
          style={{ paddingLeft: MP.rowPadX }}
        >
          <View style={{ marginTop: model.rowLogoTop }}>{leading}</View>
          <View
            className="flex-1 justify-center"
            style={{
              minHeight: model.rowMinHeight,
              paddingTop:
                model.rowPadTop + (hasInsetSeparator ? HAIRLINE_ROOM : 0),
              paddingBottom: model.rowPadBottom,
              paddingRight: MP.rowPadX,
              borderTopWidth: hasInsetSeparator ? StyleSheet.hairlineWidth : 0,
              borderTopColor: colors.separator,
            }}
          >
            {body}
          </View>
          {trailing}
        </HStack>,
        onPress !== undefined || onLongPress !== undefined,
      ),
    );
  }

  const metrics = frameMetrics(preset, size, isLarge, separator);
  const content = (
    <HStack
      style={{
        minHeight: metrics.minHeight,
        paddingVertical: metrics.padY,
        paddingLeft: metrics.padLeft,
        paddingRight: metrics.padRight,
        gap: metrics.gap,
        borderRadius: metrics.radius,
      }}
    >
      {leading}
      <View
        // A value gives way before the label it belongs to, which is short and fixed.
        className={value !== undefined && !isLarge && preset !== "profile" ? "shrink-0 grow" : "flex-1"}
        style={{
          minWidth: preset === "profile" ? undefined : 0,
          gap: metrics.bodyGap,
        }}
      >
        {body}
        {isLarge && preset !== "profile" ? value : null}
      </View>
      {!isLarge || preset === "profile" ? value : null}
      {trailing}
    </HStack>
  );
  return finish(
    renderSurface(
      content,
      onPress !== undefined ||
        onLongPress !== undefined ||
        preset === "profile",
    ),
  );
}
