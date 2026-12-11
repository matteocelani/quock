// Typed wrapper over the QuockContextMenu view (modules/native-text): the system context menu around React children.
// Null where the module is not built, so callers render their children bare.

import { requireNativeView, requireOptionalNativeModule } from "expo";
import React from "react";
import type { StyleProp, ViewStyle } from "react-native";

export interface ContextMenuItem {
  id: string;
  title: string;
  // SF Symbols name, drawn on the trailing side of the row.
  symbol?: string;
  isDestructive?: boolean;
}

interface NativeContextMenuProps {
  items: string;
  isPrimary?: boolean;
  menuLabel?: string;
  cornerRadius?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children?: React.ReactNode;
  onItemPress: (event: { nativeEvent: { id: string } }) => void;
}

const MODULE_NAME = "QuockContextMenu";

function load(): React.ComponentType<NativeContextMenuProps> | null {
  if (requireOptionalNativeModule(MODULE_NAME) === null) return null;
  try {
    return requireNativeView<NativeContextMenuProps>(MODULE_NAME);
  } catch (err) {
    console.warn("[native-text] context menu view unavailable:", err);
    return null;
  }
}

const NativeView = load();

export const isNativeContextMenuSupported = NativeView !== null;

export interface ContextMenuProps {
  items: readonly ContextMenuItem[];
  onItemPress: (id: string) => void;
  // True opens the menu on a plain tap (a pull-down) instead of a long-press.
  isPrimary?: boolean;
  // What VoiceOver reads for the tap target of a primary menu, which sits over the children.
  menuLabel?: string;
  // The lifted preview is clipped to this radius, so a rounded bubble lifts as itself.
  cornerRadius?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children: React.ReactNode;
}

export function ContextMenu({
  items,
  onItemPress,
  isPrimary = false,
  menuLabel,
  cornerRadius = 0,
  style,
  testID,
  children,
}: ContextMenuProps): React.ReactElement {
  const serialised = React.useMemo(() => JSON.stringify(items), [items]);
  if (NativeView === null) return <>{children}</>;
  return (
    <NativeView
      items={serialised}
      isPrimary={isPrimary}
      menuLabel={menuLabel}
      cornerRadius={cornerRadius}
      style={style}
      testID={testID}
      onItemPress={(event): void => onItemPress(event.nativeEvent.id)}
    >
      {children}
    </NativeView>
  );
}
