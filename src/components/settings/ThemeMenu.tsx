// Settings → Theme pull-down: System, Light, Dark with a check on the current one. It grows from the value, above it when there is no room below.

// design: 50-settings.html#Settings · theme menu

import React from "react";
import Moon from "lucide-react-native/icons/moon";
import Sun from "lucide-react-native/icons/sun";
import SunMoon from "lucide-react-native/icons/sun-moon";
import { type LucideIcon } from "lucide-react-native";
import { MenuLayer } from "@/components/layout/MenuLayer";
import type { ThemeMode } from "@/lib/theme/ThemeContext";
import { componentLayout } from "@/lib/design/tokens";
import { useDevice } from "@/lib/device/DeviceProvider";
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

export function ThemeMenu({ visible, anchor, mode, onSelect, onClose }: ThemeMenuProps): React.ReactElement | null {
  // Edges are in window points, as the row is measured; MenuLayer keeps the menu on the display.
  const windowWidth = useDevice().window.width;
  const menu = componentLayout.themeMenu;
  return (
    <MenuLayer
      isOpen={visible}
      // Grown from the value: inset from the row's top, or ending inset from its bottom when flipped above.
      anchor={{ ...anchor, top: anchor.top + menu.dropOffset, bottom: anchor.bottom - menu.dropOffset }}
      placement="cover"
      edge={{ right: windowWidth - (anchor.left + anchor.width) + menu.edgeInset }}
      width={menu.width}
      sections={[
        OPTIONS.map((option) => ({
          label: option.label,
          icon: option.icon,
          isChecked: option.mode === mode,
          onPress: (): void => onSelect(option.mode),
        })),
      ]}
      onClose={onClose}
      testID="theme-menu"
    />
  );
}
