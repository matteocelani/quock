// The conversation's layout: thread under the floating header, composer over the thread's foot, overlays above both.
// It owns the geometry (header room, keyboard lift, the measured composer) so the screen only fills the slots.

import clsx from "clsx";
import React, { useState } from "react";
import { View } from "react-native";
import { ScrollEdgeBlur } from "@/components/layout/ScrollEdgeBlur";
import { componentLayout } from "@/lib/design/tokens";
import { useDevice } from "@/lib/device/DeviceProvider";
import { composerKeyboardLift } from "@/lib/device/keyboardLift";
import { useSettledKeyboard } from "@/lib/device/settledKeyboard";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const TABLE_FADE = componentLayout.thread.tableFade;

export interface ChatScreenGeometry {
  // The safe-area top, where the header's orb row starts.
  top: number;
  // The bottom of the orb row: Home's hero centres below it.
  orbBottom: number;
  // The bottom of the whole floating header: overlays clear it.
  headerBottom: number;
  // The first turn sits a fixed gap under the orbs.
  threadTop: number;
  // The composer plus, while it is up, the keyboard's lift: a list pads by it so its tail lands clear of both.
  bottomInset: number;
  composerHeight: number;
  // How far the field has grown past one line.
  fieldGrowth: number;
  // The part of the composer that sinks under the keyboard.
  disclaimerHeight: number;
  safeBottom: number;
  // Set on a table only: how far above the window's bottom the thread ends, at the fold.
  foldBottom?: number;
}

// What the composer reports back so the geometry tracks it as it grows (attachment and chip rows, a longer draft).
export interface ChatComposerReport {
  onHeightChange: (height: number) => void;
  onFieldGrowthChange: (growth: number) => void;
  onDisclaimerHeightChange: (height: number) => void;
  // Inert: the composer dims its card and disables its glass itself, since glass under a see-through parent draws blank.
  isInert: boolean;
}

// Live, dimmed and inert (a chat that failed to load keeps it in view), or gone (nothing to write into).
export type ChatComposerState = "live" | "inert" | "hidden";

export interface ChatScreenProps {
  // The root the overlays draw in, so rows measure their anchors against it.
  rootRef?: React.RefObject<View | null>;
  // Rides at the top of the thread, so the thread slot is handed it to place inside what scrolls.
  banner?: React.ReactElement;
  thread: (geometry: ChatScreenGeometry, banner: React.ReactElement | undefined) => React.ReactNode;
  composer: (report: ChatComposerReport) => React.ReactNode;
  composerState?: ChatComposerState;
  // The composer's resting height before its first layout reports the real one.
  initialComposerHeight: number;
  overlays?: (geometry: ChatScreenGeometry) => React.ReactNode;
}

export function ChatScreen({
  rootRef,
  banner,
  thread,
  composer,
  composerState = "live",
  initialComposerHeight,
  overlays,
}: ChatScreenProps): React.ReactElement {
  const colors = useThemeColors();
  const { window, regions } = useDevice();
  const isKeyboardVisible = useSettledKeyboard((s) => s.isVisible);
  const keyboardHeight = useSettledKeyboard((s) => s.height);
  const [composerHeight, setComposerHeight] = useState<number>(initialComposerHeight);
  const [fieldGrowth, setFieldGrowth] = useState<number>(0);
  const [disclaimerHeight, setDisclaimerHeight] = useState<number>(0);
  const top = regions.reading.y;
  const safeBottom = window.height - (regions.composer.y + regions.composer.height);
  const orbBottom = top + componentLayout.floatingHeader.orbHeight;
  // Real content padding, not the native keyboard inset: FlashList v2's scrollToEnd ignores the latter.
  // On a table the thread ends at the fold and the composer rests on the base, until the keyboard lifts it over the thread.
  const isOnTable = regions.composer.y > regions.reading.y;
  const threadBottom = regions.reading.y + regions.reading.height;
  const foldBottom = window.height - threadBottom;
  const composerRise = isKeyboardVisible
    ? composerHeight -
      disclaimerHeight +
      composerKeyboardLift(keyboardHeight, safeBottom)
    : composerHeight;
  const bottomInset = isOnTable ? Math.max(composerRise - foldBottom, TABLE_FADE) : composerRise;
  const geometry: ChatScreenGeometry = {
    top,
    orbBottom,
    headerBottom: top + componentLayout.floatingHeader.height,
    threadTop: orbBottom + componentLayout.thread.topGap,
    bottomInset,
    composerHeight,
    fieldGrowth,
    disclaimerHeight,
    safeBottom,
    ...(isOnTable ? { foldBottom } : {}),
  };
  const isInert = composerState === "inert";
  return (
    <View ref={rootRef} className="flex-1 bg-background">
      {/* The thread fills the screen edge to edge and scrolls under the header and the composer. */}
      <View
        className={clsx("bg-background", !isOnTable && "flex-1")}
        style={isOnTable ? { height: threadBottom } : undefined}
      >
        {thread(geometry, banner)}
        {isOnTable ? (
          <ScrollEdgeBlur
            edge="bottom"
            variant="fade"
            height={TABLE_FADE}
            intensity={0}
            fade={{ color: colors.background, height: TABLE_FADE }}
          />
        ) : null}
      </View>
      <View
        className={clsx("absolute inset-0", composerState === "hidden" && "hidden")}
        pointerEvents={isInert ? "none" : "box-none"}
        // Inert, so VoiceOver skips it too rather than landing in a field that cannot send.
        accessibilityElementsHidden={isInert}
        importantForAccessibility={isInert ? "no-hide-descendants" : "auto"}
      >
        {composer({
          onHeightChange: setComposerHeight,
          onFieldGrowthChange: setFieldGrowth,
          onDisclaimerHeightChange: setDisclaimerHeight,
          isInert,
        })}
      </View>
      {overlays?.(geometry)}
    </View>
  );
}
