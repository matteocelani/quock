// Long-press on a message you sent: the system context menu with Copy, Edit and Share…. The bubble lifts in place and
// the background blurs, all drawn by iOS. Where the native module is absent, Menu draws the same over a lifted copy.

// design: 60-overlays.html#Overlays · message menu

import * as Clipboard from "expo-clipboard";
import React, { useCallback, useMemo, useState } from "react";
import { Pressable as RNPressable, Share, View, useWindowDimensions } from "react-native";
import Animated, { measure, runOnJS, runOnUI, useAnimatedRef } from "react-native-reanimated";
import Copy from "lucide-react-native/icons/copy";
import Pencil from "lucide-react-native/icons/pencil";
import ShareIcon from "lucide-react-native/icons/share";
import { type LucideIcon } from "lucide-react-native";
import { MenuLayer } from "@/components/ui/MenuLayer";
import { boxShadow, componentLayout, nativeMenu } from "@/lib/design/tokens";
import { useHaptics } from "@/lib/hooks/useHaptics";
import {
  ContextMenu,
  isNativeContextMenuSupported,
  type ContextMenuItem,
} from "@/lib/native/NativeContextMenu";
import type { AnchorRect } from "@/lib/types/geometry";

const COPY_ID = "copy";
const EDIT_ID = "edit";
const SHARE_ID = "share";
// The Lucide glyph the fallback menu draws for each item's SF Symbol.
const FALLBACK_ICONS: Record<string, LucideIcon> = { [COPY_ID]: Copy, [EDIT_ID]: Pencil, [SHARE_ID]: ShareIcon };
const NO_ANCHOR: AnchorRect = { top: 0, bottom: 0, left: 0, width: 0 };

// Dev previews only: while true, a fallback bubble opens its menu as it lays out, so the frame needs no long-press.
export const devPreviewMessageMenu: { current: boolean } = { current: false };
const PREVIEW_OPEN_DELAY_MS = 600;

export function userMessageMenuItems(canEdit: boolean): ContextMenuItem[] {
  return [
    { id: COPY_ID, title: "Copy", symbol: "doc.on.doc" },
    ...(canEdit ? [{ id: EDIT_ID, title: "Edit", symbol: "pencil" }] : []),
    { id: SHARE_ID, title: "Share…", symbol: "square.and.arrow.up" },
  ];
}

export interface UserMessageMenuProps {
  content: string;
  // Absent while the message cannot be edited, which drops the item.
  onEdit?: () => void;
  children: React.ReactNode;
}

interface FallbackMenuProps {
  items: readonly ContextMenuItem[];
  onItemPress: (id: string) => void;
  children: React.ReactNode;
}

function FallbackMenu({ items, onItemPress, children }: FallbackMenuProps): React.ReactElement {
  const haptics = useHaptics();
  const { width: windowWidth } = useWindowDimensions();
  // Measured on the UI thread: the turn's entrance spring moves the bubble there, and a JS-side measure reads the
  // transform it started from.
  const bubbleRef = useAnimatedRef<View>();
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);
  const place = useCallback((x: number, y: number, width: number, height: number): void => {
    setAnchor({ top: y, bottom: y + height, left: x, width });
  }, []);
  const open = useCallback((): void => {
    haptics.medium();
    runOnUI((): void => {
      "worklet";
      const frame = measure(bubbleRef);
      if (frame !== null) runOnJS(place)(frame.pageX, frame.pageY, frame.width, frame.height);
    })();
  }, [bubbleRef, haptics, place]);
  const close = useCallback((): void => setAnchor(null), []);
  const shown = anchor ?? NO_ANCHOR;
  return (
    <>
      <RNPressable
        onLongPress={open}
        onLayout={(): void => {
          // Waits for the list to settle its first layout, so the lifted copy lands on the bubble.
          if (devPreviewMessageMenu.current && anchor === null) setTimeout(open, PREVIEW_OPEN_DELAY_MS);
        }}
        accessibilityHint="Long-press for Copy, Edit and Share"
      >
        <Animated.View ref={bubbleRef}>{children}</Animated.View>
      </RNPressable>
      <MenuLayer
        isOpen={anchor !== null}
        isModal
        anchor={shown}
        gap={componentLayout.menu.nearGap}
        edge={{ right: windowWidth - (shown.left + shown.width) }}
        backdrop="dim"
        preview={
          anchor === null ? undefined : (
            <View
              className="bg-background"
              style={{
                position: "absolute",
                top: anchor.top,
                left: anchor.left,
                width: anchor.width,
                borderRadius: nativeMenu.bubbleRadius,
                boxShadow: boxShadow.liftedRow,
              }}
            >
              {children}
            </View>
          )
        }
        sections={[
          items.map((item) => ({
            label: item.title,
            icon: FALLBACK_ICONS[item.id],
            onPress: (): void => onItemPress(item.id),
          })),
        ]}
        onClose={close}
        testID="user-message-menu"
      />
    </>
  );
}

export function UserMessageMenu({
  content,
  onEdit,
  children,
}: UserMessageMenuProps): React.ReactElement {
  const items = useMemo(() => userMessageMenuItems(onEdit !== undefined), [onEdit]);
  const handlePress = useCallback(
    (id: string): void => {
      if (id === COPY_ID) {
        Clipboard.setStringAsync(content).catch((err: unknown) => {
          console.warn("UserMessageMenu: clipboard write failed", err);
        });
      } else if (id === EDIT_ID) {
        onEdit?.();
      } else if (id === SHARE_ID) {
        Share.share({ message: content }).catch((err: unknown) => {
          console.warn("UserMessageMenu: share failed", err);
        });
      }
    },
    [content, onEdit],
  );
  if (!isNativeContextMenuSupported) {
    return (
      <FallbackMenu items={items} onItemPress={handlePress}>
        <View>{children}</View>
      </FallbackMenu>
    );
  }
  return (
    <ContextMenu
      items={items}
      onItemPress={handlePress}
      cornerRadius={nativeMenu.bubbleRadius}
      // Hugs the bubble: a full-width wrapper would lift the empty gutter along with it.
      style={{ maxWidth: "80%" }}
    >
      <View>{children}</View>
    </ContextMenu>
  );
}
