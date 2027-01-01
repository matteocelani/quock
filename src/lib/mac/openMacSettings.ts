import { macShell } from "@/lib/mac/macShell";
import { useMacPrefsStore, type MacSettingsPane } from "@/lib/stores/macPrefs.store";

// Opens the Settings window, or brings it forward: on the pane named, else on the last one used.
export function openMacSettings(pane?: MacSettingsPane): void {
  if (pane !== undefined) useMacPrefsStore.getState().setSettingsPane(pane);
  macShell.openSettings();
}
