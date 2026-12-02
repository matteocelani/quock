// Settings → Theme pull-down: System, Light, Dark with a check on the current one. It grows from the value, above it when there is no room below.

import React from "react";
import { Pressable as RNPressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Check from "lucide-react-native/icons/check";
import Moon from "lucide-react-native/icons/moon";
import Sun from "lucide-react-native/icons/sun";
import SunMoon from "lucide-react-native/icons/sun-moon";
import { type LucideIcon } from "lucide-react-native";
import { MenuDivider, MenuItem, MenuSurface } from "@/components/settings/MenuParts";
import type { ThemeMode } from "@/lib/theme/ThemeContext";
import { componentLayout, zLayer } from "@/lib/design/tokens";
import type { AnchorRect } from "@/lib/types/geometry";

export interface ThemeMenuProps {
  visible: boolean;
  // The Theme row's window rect, so the menu opens from its trailing edge.
  anchor: AnchorRect;
  mode: ThemeMode;
  onSelect: (mode: ThemeMode) => void;
  onClose: () => void;
}

const OPTIONS: readonly { mode: ThemeMode; label: string; icon: LucideIcon }[] = [
  { mode: "system", label: "System", icon: SunMoon },
  { mode: "light", label: "Light", icon: Sun },
  { mode: "dark", label: "Dark", icon: Moon },
];
const MENU_HEIGHT = componentLayout.chatMenu.itemHeight * OPTIONS.length + StyleSheet.hairlineWidth * (OPTIONS.length - 1);

export function ThemeMenu({ visible, anchor, mode, onSelect, onClose }: ThemeMenuProps): React.ReactElement | null {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  if (!visible) return null;
  const menu = componentLayout.themeMenu;
  const fromRowTop = anchor.top + menu.dropOffset;
  // Below the value when it fits above the home indicator, else the menu ends where the row begins.
  const top =
    fromRowTop + MENU_HEIGHT > windowHeight - insets.bottom
      ? Math.max(insets.top, anchor.bottom - menu.dropOffset - MENU_HEIGHT)
      : fromRowTop;
  return (
    <View className="absolute inset-0" style={{ zIndex: zLayer.menu }} pointerEvents="box-none">
      <RNPressable className="absolute inset-0" onPress={onClose} accessibilityLabel="Close menu" />
      <MenuSurface
        style={{
          top,
          right: windowWidth - (anchor.left + anchor.width) + menu.edgeInset,
          width: menu.width,
        }}
      >
        {OPTIONS.map((option, index) => (
          <React.Fragment key={option.mode}>
            {index > 0 ? <MenuDivider /> : null}
            <MenuItem
              label={option.label}
              icon={option.icon}
              onPress={(): void => onSelect(option.mode)}
              hasCheckColumn
              isChecked={option.mode === mode}
              CheckIcon={Check}
            />
          </React.Fragment>
        ))}
      </MenuSurface>
    </View>
  );
}
