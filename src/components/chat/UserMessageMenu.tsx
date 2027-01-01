// Long-press on a message you sent: the system context menu with Copy, Edit and Share…. The bubble lifts in place and
// the background blurs, all drawn by iOS. Where the native module is absent, Menu draws the same over a lifted copy.

// design: 60-overlays.html#Overlays · message menu

import * as Clipboard from "expo-clipboard";
import React, { useCallback, useMemo, useState } from "react";
import { View } from "react-native";
import Animated, { measure, runOnJS, runOnUI, useAnimatedRef } from "react-native-reanimated";
import Copy from "lucide-react-native/icons/copy";
import Pencil from "lucide-react-native/icons/pencil";
import ShareIcon from "lucide-react-native/icons/share";
import { type LucideIcon } from "lucide-react-native";
import { MenuLayer } from "@/components/layout/MenuLayer";
import { Pressable } from "@/components/ui/Pressable";
import { boxShadow, componentLayout, nativeMenu } from "@/lib/design/tokens";
import { useDevice, useLayoutMetrics } from "@/lib/device/DeviceProvider";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import { MacControl } from "@/lib/mac/MacControl";
import { shareItems } from "@/lib/mac/shareItems";
import { previewFlag } from "@/lib/dev/previewFlags";
import { messageCopyFailedToast, messageShareFailedToast } from "@/lib/hooks/systemToasts";
import { useToast } from "@/lib/hooks/useToast";
import {
  ContextMenu,
  isNativeContextMenuSupported,
  type ContextMenuItem,
} from "@/lib/native/NativeContextMenu";
import type { AnchorRect } from "@/lib/types/geometry";
import { USER_MESSAGE_MENU_PREVIEW_OPEN_DELAY_MS } from "@/modules/chat/constants";

const COPY_ID = "copy";
const EDIT_ID = "edit";
const SHARE_ID = "share";
// The Lucide glyph the fallback menu draws for each item's SF Symbol.
const FALLBACK_ICONS: Record<string, LucideIcon> = { [COPY_ID]: Copy, [EDIT_ID]: Pencil, [SHARE_ID]: ShareIcon };
const NO_ANCHOR: AnchorRect = { top: 0, bottom: 0, left: 0, width: 0 };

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
  // Menu edges are in window points, as the bubble is measured; MenuLayer keeps the menu on the display.
  const windowWidth = useDevice().window.width;
  // Measured on the UI thread: the turn's entrance spring moves the bubble there, and a JS-side measure reads the
  // transform it started from.
  const bubbleRef = useAnimatedRef<View>();
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);
  const place = useCallback((x: number, y: number, width: number, height: number): void => {
    setAnchor({ top: y, bottom: y + height, left: x, width });
  }, []);
  const open = useCallback((): void => {
    runOnUI((): void => {
      "worklet";
      const frame = measure(bubbleRef);
      if (frame !== null) runOnJS(place)(frame.pageX, frame.pageY, frame.width, frame.height);
    })();
  }, [bubbleRef, place]);
  const close = useCallback((): void => setAnchor(null), []);
  const shown = anchor ?? NO_ANCHOR;
  return (
    <>
      {/* Pressable plays the menu's Medium on the long press. */}
      <Pressable
        onLongPress={open}
        scale={1}
        onLayout={(): void => {
          // Waits for the list to settle its first layout, so the lifted copy lands on the bubble.
          if (previewFlag("shouldOpenMessageMenu") && anchor === null) setTimeout(open, USER_MESSAGE_MENU_PREVIEW_OPEN_DELAY_MS);
        }}
        accessibilityRole="none"
        accessibilityHint="Long-press for Copy, Edit and Share"
      >
        <Animated.View ref={bubbleRef}>{children}</Animated.View>
      </Pressable>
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
  const { bubbleMax } = useLayoutMetrics();
  const toast = useToast();
  // Annotated because a failure toast's Try Again calls this same handler.
  const handlePress: (id: string) => void = useCallback(
    (id: string): void => {
      if (id === COPY_ID) {
        Clipboard.setStringAsync(content).catch((err: unknown) => {
          console.warn("UserMessageMenu: clipboard write failed", err);
          toast(messageCopyFailedToast((): void => handlePress(COPY_ID)));
        });
      } else if (id === EDIT_ID) {
        onEdit?.();
      } else if (id === SHARE_ID) {
        shareItems({ message: content }).catch((err: unknown) => {
          console.warn("UserMessageMenu: share failed", err);
          toast(messageShareFailedToast((): void => handlePress(SHARE_ID)));
        });
      }
    },
    [content, onEdit, toast],
  );
  if (IS_MAC_BUILD) {
    return (
      // The Mac draws no glyphs in a context menu.
      <MacControl
        contextMenu={items.map(({ id, title }) => ({ id, title }))}
        onItemPress={handlePress}
        style={{ maxWidth: bubbleMax }}
      >
        <View>{children}</View>
      </MacControl>
    );
  }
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
      // Hugs the bubble, capped as the bubble is: a full-width wrapper would lift the empty gutter along with it.
      style={{ maxWidth: bubbleMax }}
    >
      <View>{children}</View>
    </ContextMenu>
  );
}
