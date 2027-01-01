// A native layer around a control React draws: its menu on press, its right-click menu, its tooltip and its hover.
// Renders the children bare where the module is not built.

import { requireNativeView, requireOptionalNativeModule } from "expo";
import React from "react";
import type { StyleProp, ViewStyle } from "react-native";
import type { MacMenuItem } from "@/lib/mac/types";

interface NativeMacControlRef {
  openMenu: () => Promise<void>;
}

interface NativeMacControlProps {
  ref?: React.Ref<NativeMacControlRef>;
  menu?: string;
  contextMenu?: string;
  tooltip?: string;
  isDisabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  onItemPress: (event: { nativeEvent: { id: string } }) => void;
  onHover: (event: { nativeEvent: { isHovered: boolean } }) => void;
  onContextMenu: (event: { nativeEvent: { isOpen: boolean } }) => void;
}

const MODULE_NAME = "MacShell";
const NativeView =
  requireOptionalNativeModule(MODULE_NAME) === null ? null : requireNativeView<NativeMacControlProps>(MODULE_NAME);

export interface MacControlHandle {
  openMenu: () => void;
}

export interface MacControlProps {
  ref?: React.Ref<MacControlHandle>;
  // Opens on press, in place of an onPress of the children.
  menu?: readonly MacMenuItem[];
  contextMenu?: readonly MacMenuItem[];
  onItemPress?: (id: string) => void;
  tooltip?: string;
  onHoverChange?: (isHovered: boolean) => void;
  // While `contextMenu` is up, for a row to say that it is the one meant.
  onContextMenuChange?: (isOpen: boolean) => void;
  isDisabled?: boolean;
  // What VoiceOver reads for the menu button, which lies over the children.
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

export function MacControl({
  ref,
  menu,
  contextMenu,
  onItemPress,
  tooltip,
  onHoverChange,
  onContextMenuChange,
  isDisabled,
  accessibilityLabel,
  testID,
  style,
  children,
}: MacControlProps): React.ReactElement {
  const view = React.useRef<NativeMacControlRef>(null);
  React.useImperativeHandle(
    ref,
    () => ({
      openMenu: (): void => {
        view.current?.openMenu().catch((err: unknown) => {
          console.warn("[mac] the menu did not open:", err);
        });
      },
    }),
    [],
  );
  const menuJson = React.useMemo(() => (menu === undefined ? undefined : JSON.stringify(menu)), [menu]);
  const contextJson = React.useMemo(
    () => (contextMenu === undefined ? undefined : JSON.stringify(contextMenu)),
    [contextMenu],
  );
  if (NativeView === null) return <>{children}</>;
  return (
    <NativeView
      ref={view}
      {...(menuJson !== undefined ? { menu: menuJson } : {})}
      {...(contextJson !== undefined ? { contextMenu: contextJson } : {})}
      {...(tooltip !== undefined ? { tooltip } : {})}
      {...(isDisabled !== undefined ? { isDisabled } : {})}
      {...(accessibilityLabel !== undefined ? { accessibilityLabel } : {})}
      {...(testID !== undefined ? { testID } : {})}
      style={style}
      onItemPress={(event): void => onItemPress?.(event.nativeEvent.id)}
      onHover={(event): void => onHoverChange?.(event.nativeEvent.isHovered)}
      onContextMenu={(event): void => onContextMenuChange?.(event.nativeEvent.isOpen)}
    >
      {children}
    </NativeView>
  );
}
