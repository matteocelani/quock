import { AppRegistry } from "react-native";
import { MacModelsWindow } from "@/components/mac/models/MacModelsWindow";
import { MacSettingsWindow } from "@/components/mac/settings/MacSettingsWindow";
import { macShell } from "@/lib/mac/macShell";

// The names `MacSideWindow` in modules/mac-shell asks React for.
export function registerMacWindows(): void {
  AppRegistry.registerComponent("MacModels", () => MacModelsWindow);
  AppRegistry.registerComponent("MacSettings", () => MacSettingsWindow);
  macShell.surfacesAreNamed();
}
