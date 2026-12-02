// The long-press menu on a downloaded size: the platform's own action sheet, with Remove last and red.

import { ActionSheetIOS, Alert, Platform } from "react-native";

export interface ModelMenuOptions {
  title: string;
  removeLabel: string;
  // In the default-model picker a tap already sets the default, so the menu leaves out "Set as Default".
  isDefaultMode: boolean;
  onUse: () => void;
  onSetDefault: () => void;
  onRemove: () => void;
}

interface MenuItem {
  label: string;
  run: () => void;
  isDestructive?: boolean;
}

export function showModelMenu(options: ModelMenuOptions): void {
  const items: MenuItem[] = [
    options.isDefaultMode
      ? { label: "Set as Default", run: options.onSetDefault }
      : { label: "Use", run: options.onUse },
    ...(options.isDefaultMode ? [] : [{ label: "Set as Default", run: options.onSetDefault }]),
    { label: options.removeLabel, run: options.onRemove, isDestructive: true },
  ];
  if (Platform.OS === "ios") {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: options.title,
        options: [...items.map((i) => i.label), "Cancel"],
        cancelButtonIndex: items.length,
        destructiveButtonIndex: items.length - 1,
      },
      (index) => items[index]?.run(),
    );
    return;
  }
  Alert.alert(options.title, undefined, [
    ...items.map((i) => ({
      text: i.label,
      style: i.isDestructive ? ("destructive" as const) : ("default" as const),
      onPress: i.run,
    })),
    { text: "Cancel", style: "cancel" as const },
  ]);
}
