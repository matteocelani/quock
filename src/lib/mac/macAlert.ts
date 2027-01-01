// A system alert that has the window to itself: the toolbar and the menus wait for its answer, as under a sheet.

import { Alert, type AlertButton } from "react-native";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";

const OK: readonly AlertButton[] = [{ text: "OK" }];

export function macAlert(title: string, message?: string, buttons: readonly AlertButton[] = OK): void {
  const release = useMacWindowStore.getState().holdSheet();
  Alert.alert(
    title,
    message,
    buttons.map((button) => ({
      ...button,
      onPress: (): void => {
        release();
        button.onPress?.();
      },
    })),
  );
}
