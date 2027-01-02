// Long-press on a fact: the row lifts over the blurred, dimmed page with a menu of Copy, Edit… and Forget (red, apart).

// design: 50-settings.html#Settings · memory fact menu

import React from "react";
import { View } from "react-native";
import Copy from "lucide-react-native/icons/copy";
import Pencil from "lucide-react-native/icons/pencil";
import Trash2 from "lucide-react-native/icons/trash-2";
import { MenuLayer } from "@/components/layout/MenuLayer";
import { Text } from "@/components/ui/Text";
import { boxShadow, componentLayout } from "@/lib/design/tokens";
import { useDevice } from "@/lib/device/DeviceProvider";
import type { AnchorRect } from "@/lib/types/geometry";

const LIFT_RADIUS = componentLayout.drawer.profileRadius;

export interface FactMenuProps {
  isOpen: boolean;
  content: string;
  // The pressed row in the space the menu is laid out in: the page, or the window around the card.
  anchor: AnchorRect;
  onClose: () => void;
  onCopy: () => void;
  onEdit: () => void;
  onForget: () => void;
}

export function FactMenu({
  isOpen,
  content,
  anchor,
  onClose,
  onCopy,
  onEdit,
  onForget,
}: FactMenuProps): React.ReactElement | null {
  const inset = componentLayout.listSection.insetX;
  const windowWidth = useDevice().window.width;
  return (
    <MenuLayer
      isOpen={isOpen}
      anchor={anchor}
      edge={{ left: anchor.left }}
      backdrop="dim"
      preview={
        <View
          className="absolute bg-surface-raised-card justify-center"
          style={{
            left: anchor.left,
            right: windowWidth - anchor.left - anchor.width,
            top: anchor.top,
            minHeight: anchor.bottom - anchor.top,
            paddingLeft: inset,
            paddingRight: componentLayout.listSection.rowPadRight,
            borderRadius: LIFT_RADIUS,
            boxShadow: boxShadow.liftedRow,
          }}
        >
          <Text numberOfLines={2}>
            {content}
          </Text>
        </View>
      }
      sections={[
        [
          { label: "Copy", icon: Copy, onPress: onCopy },
          { label: "Edit…", icon: Pencil, onPress: onEdit },
        ],
        [{ label: "Forget", icon: Trash2, onPress: onForget, tone: "destructive" }],
      ]}
      onClose={onClose}
      testID="fact-menu"
    />
  );
}
