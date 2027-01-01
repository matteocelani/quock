// A popover hung from the control that opened it, under it when there is room and over it when there is not.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { MacPressable } from "@/components/mac/MacPressable";
import { Presenter } from "@/components/layout/Presenter";
import { MacKeys, type MacKey, type MacKeysHandle } from "@/lib/mac/MacKeys";
import { useDevice } from "@/lib/device/DeviceProvider";
import type { Rect } from "@/lib/device/types";
import { macPopover, macSheet } from "@/lib/design/tokens/components/mac";
import { useTheme, useThemeColors } from "@/lib/theme/ThemeContext";

export interface MacPopoverAnchor {
  ref: React.RefObject<View | null>;
  rect: Rect | null;
  open: () => void;
  close: () => void;
}

// Put `ref` on the control and call `open` from its press; the popover shows while `rect` is set.
export function useMacPopover(): MacPopoverAnchor {
  const ref = useRef<View | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const open = useCallback((): void => {
    ref.current?.measureInWindow((x, y, width, height) => setRect({ x, y, width, height }));
  }, []);
  const close = useCallback((): void => setRect(null), []);
  return { ref, rect, open, close };
}

export interface MacPopoverProps {
  anchor: Rect | null;
  onClose: () => void;
  width: number;
  maxHeight: number;
  gap?: number;
  // Keys its content answers, besides Escape, which closes it.
  keys?: readonly MacKey[];
  onKey?: (key: MacKey) => void;
  children: React.ReactNode;
  testID?: string;
}

const { tip } = macPopover;
const TIP_UP = "M0 10 C5 10 9 1 12 1 C15 1 19 10 24 10 Z";
const TIP_DOWN = "M0 0 C5 0 9 9 12 9 C15 9 19 0 24 0 Z";

const KEYS: readonly MacKey[] = ["escape"];

export function MacPopover({
  anchor,
  onClose,
  width,
  maxHeight,
  gap = macPopover.gap,
  keys: contentKeys,
  onKey,
  children,
  testID,
}: MacPopoverProps): React.ReactElement {
  const { window } = useDevice();
  const colors = useThemeColors();
  const { resolved } = useTheme();
  const tint = macPopover.tint[resolved];
  const keys = useRef<MacKeysHandle>(null);
  const [height, setHeight] = useState<number>(0);
  const taken = useMemo(() => (contentKeys === undefined ? KEYS : [...KEYS, ...contentKeys]), [contentKeys]);
  const place = anchor ?? { x: 0, y: 0, width: 0, height: 0 };
  const below = place.y + place.height + gap;
  const isBelow = below + Math.min(height, maxHeight) + macPopover.edge <= window.height;
  const left = Math.min(
    Math.max(macPopover.edge, place.x + (place.width - width) / 2),
    window.width - width - macPopover.edge,
  );
  const tipLeft = Math.min(
    Math.max(left + macPopover.radius, place.x + (place.width - tip.width) / 2),
    left + width - macPopover.radius - tip.width,
  );
  // It was placed for the window as it was: a new size moves what it points at, and a new appearance under it has AppKit
  // draw the title over the sidebar until it is gone.
  const isOpen = anchor !== null;
  const look = `${resolved} ${window.width}x${window.height}`;
  const openLook = useRef<string | null>(null);
  useEffect(() => {
    if (!isOpen) openLook.current = null;
    else if (openLook.current === null) openLook.current = look;
    else if (openLook.current !== look) onClose();
  }, [isOpen, look, onClose]);
  return (
    <Presenter
      isOpen={isOpen}
      onRequestClose={onClose}
      onShow={(): void => keys.current?.focus()}
      animation="fade"
      {...(testID !== undefined ? { testID } : {})}
    >
      <MacKeys ref={keys} isFocusable keys={taken} onKey={(key): void => (key === "escape" ? onClose() : onKey?.(key))} style={StyleSheet.absoluteFill}>
        <MacPressable onPress={onClose} accessibilityLabel="Close" className="absolute inset-0">
          <View className="h-full w-full" />
        </MacPressable>
        <View
          onLayout={(event): void => setHeight(event.nativeEvent.layout.height)}
          className="absolute overflow-hidden bg-mac-content"
          style={{
            left,
            width,
            maxHeight,
            borderRadius: macPopover.radius,
            boxShadow: macSheet.shadow,
            ...(isBelow ? { top: below } : { bottom: window.height - place.y + gap }),
          }}
        >
          <View pointerEvents="none" className="absolute inset-0" style={{ backgroundColor: tint }} />
          {children}
        </View>
        <View
          pointerEvents="none"
          className="absolute"
          style={{ left: tipLeft, ...(isBelow ? { top: below - tip.height } : { bottom: window.height - place.y + gap - tip.height }) }}
        >
          <Svg width={tip.width} height={tip.height}>
            <Path d={isBelow ? TIP_UP : TIP_DOWN} fill={colors.macContent} />
            <Path d={isBelow ? TIP_UP : TIP_DOWN} fill={tint} />
          </Svg>
        </View>
      </MacKeys>
    </Presenter>
  );
}
