// Long-press on a message you sent: the system context menu with Copy, Edit and Share…. The bubble lifts in place and
// the background blurs, all drawn by iOS. Where the native module is absent the children render bare.

import * as Clipboard from "expo-clipboard";
import React, { useCallback, useMemo } from "react";
import { Share, View } from "react-native";
import { nativeMenu } from "@/lib/design/tokens";
import {
  ContextMenu,
  type ContextMenuItem,
} from "@/lib/native/NativeContextMenu";

const COPY_ID = "copy";
const EDIT_ID = "edit";
const SHARE_ID = "share";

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
