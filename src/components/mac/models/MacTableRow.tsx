// One row of a model table: its wash, its right-click menu and the button that shows under the pointer. The button lies
// beside the pressed area, not in it, so VoiceOver reaches both.

import clsx from "clsx";
import React from "react";
import { View } from "react-native";
import { MacIconButton } from "@/components/mac/MacIconButton";
import { useMacHover } from "@/components/mac/useMacHover";
import { HStack } from "@/components/ui/HStack";
import type { IconProps } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { macModelsTable } from "@/lib/design/tokens/components/macModels";
import { MacControl } from "@/lib/mac/MacControl";
import type { MacMenuItem } from "@/lib/mac/types";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { enabledItems } from "@/modules/models/lib/macModelMenus";

export interface MacRowAction {
  icon: IconProps["icon"];
  label: string;
  isDisabled?: boolean;
  onPress: () => void;
}

export interface MacTableRowProps {
  // The whole row in words, for VoiceOver.
  label: string;
  isSelected: boolean;
  // The table has the keyboard: the selected row is filled with the accent.
  isFocused: boolean;
  isAlternate: boolean;
  menu: readonly MacMenuItem[];
  onItemPress: (id: string) => void;
  onPress: () => void;
  action?: MacRowAction | undefined;
  // Why the row cannot be used, when it cannot.
  tooltip?: string;
  // `ink` is set on a row filled with the accent, where every word and glyph takes it.
  children: (ink: string | undefined) => React.ReactNode;
  testID?: string;
}

export function MacTableRow({
  label,
  isSelected,
  isFocused,
  isAlternate,
  menu,
  onItemPress,
  onPress,
  action,
  tooltip,
  children,
  testID,
}: MacTableRowProps): React.ReactElement {
  const colors = useThemeColors();
  const [isHovered, onHoverChange] = useMacHover();
  const [isMenuOpen, setMenuOpen] = React.useState<boolean>(false);
  const isFilled = isSelected && isFocused;
  const ink = isFilled ? colors.primaryForeground : undefined;
  const wash = isFilled
    ? "bg-primary"
    : isSelected
      ? "bg-mac-selection"
      : isHovered
        ? "bg-mac-hover"
        : isAlternate && "bg-mac-row-alt";
  return (
    <MacControl
      contextMenu={menu}
      onItemPress={onItemPress}
      onHoverChange={onHoverChange}
      onContextMenuChange={setMenuOpen}
      {...(tooltip !== undefined ? { tooltip } : {})}
    >
      <View className={clsx(wash)} style={{ height: macModelsTable.rowHeight, borderRadius: macModelsTable.radius }}>
        <Pressable
          scale={1}
          onPress={onPress}
          accessibilityLabel={label}
          accessibilityState={{ selected: isSelected }}
          accessibilityActions={enabledItems(menu).map(({ id, title }) => ({ name: id, label: title }))}
          onAccessibilityAction={(event): void => onItemPress(event.nativeEvent.actionName)}
          {...(testID !== undefined ? { testID } : {})}
        >
          <HStack style={{ height: macModelsTable.rowHeight, paddingHorizontal: macModelsTable.padX }}>
            {children(ink)}
            <View style={{ width: macModelsTable.column.action }} />
          </HStack>
        </Pressable>
        {action !== undefined && isHovered ? (
          <View className="absolute inset-y-0 justify-center" style={{ right: macModelsTable.padX }}>
            <MacIconButton
              icon={action.icon}
              label={action.label}
              onPress={action.onPress}
              isDisabled={action.isDisabled === true}
              {...(ink === undefined ? {} : { color: ink })}
            />
          </View>
        ) : null}
        {/* Which row the menu is about, as the system rings it in its own lists. */}
        {isMenuOpen ? (
          <View
            pointerEvents="none"
            className="absolute inset-0 border-primary"
            style={{ borderWidth: macModelsTable.targetRing, borderRadius: macModelsTable.radius }}
          />
        ) : null}
      </View>
    </MacControl>
  );
}
