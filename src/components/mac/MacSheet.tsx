// A sheet over the window, for a choice that has to end before the page goes on. Esc closes it and Return confirms.

import React, { useEffect, useRef } from "react";
import { View } from "react-native";
import { Presenter } from "@/components/layout/Presenter";
import { MacKeys, type MacKey, type MacKeysHandle } from "@/lib/mac/MacKeys";
import { useMacWindowName } from "@/lib/mac/MacWindowName";
import { macSheet } from "@/lib/design/tokens/components/mac";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export interface MacSheetProps {
  isOpen: boolean;
  onClose: () => void;
  // What Return does, from any field inside; left out while the sheet has nothing to confirm.
  onConfirm?: () => void;
  // Takes the keyboard when the sheet is up, in place of the sheet itself: its first field.
  initialFocus?: React.RefObject<{ focus: () => void } | null>;
  width: number;
  children: React.ReactNode;
  testID?: string;
}

const KEYS: readonly MacKey[] = ["escape"];
const KEYS_WITH_CONFIRM: readonly MacKey[] = ["escape", "return"];

export function MacSheet({
  isOpen,
  onClose,
  onConfirm,
  initialFocus,
  width,
  children,
  testID,
}: MacSheetProps): React.ReactElement {
  const colors = useThemeColors();
  const keys = useRef<MacKeysHandle>(null);
  const holdSheet = useMacWindowStore((s) => s.holdSheet);
  const window = useMacWindowName();
  // With the window closed there is nothing to hold, and the menu bar still works.
  const isUp = useMacWindowStore((s) => s.openWindows.includes(window)) && isOpen;
  useEffect(() => (isUp ? holdSheet(window) : undefined), [holdSheet, isUp, window]);
  return (
    <Presenter
      isOpen={isOpen}
      onRequestClose={onClose}
      onShow={(): void => (initialFocus?.current ?? keys.current)?.focus()}
      animation="fade"
      {...(testID !== undefined ? { testID } : {})}
    >
      <View className="flex-1 items-center justify-center" style={{ backgroundColor: colors.scrimSheet }}>
        <MacKeys
          ref={keys}
          isFocusable
          keys={onConfirm === undefined ? KEYS : KEYS_WITH_CONFIRM}
          onKey={(key): void => (key === "escape" ? onClose() : onConfirm?.())}
        >
          <View
            accessibilityViewIsModal
            className="bg-mac-window"
            style={{ width, padding: macSheet.pad, borderRadius: macSheet.radius, boxShadow: macSheet.shadow }}
          >
            {children}
          </View>
        </MacKeys>
      </View>
    </Presenter>
  );
}
