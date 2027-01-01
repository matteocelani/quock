import { AppRegistry } from "react-native";
import { MacSettingsWindow } from "@/components/mac/settings/MacSettingsWindow";

// `MacShell.settingsSurface` in modules/mac-shell: the name the native window asks React for.
const SURFACE = "MacSettings";

export function registerMacSettings(): void {
  AppRegistry.registerComponent(SURFACE, () => MacSettingsWindow);
}
