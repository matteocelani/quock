import type { MacMenuItem } from "@/lib/mac/types";
import type { MacSettingsPane } from "@/lib/stores/macPrefs.store";

interface SettingsPaneItem extends MacMenuItem {
  id: MacSettingsPane;
}

export const SETTINGS_PANES: readonly SettingsPaneItem[] = [
  { id: "general", title: "General", symbol: "gearshape" },
  { id: "ollama", title: "Ollama", symbol: "cpu" },
  { id: "memory", title: "Memory", symbol: "brain.head.profile" },
  { id: "textActions", title: "Text Actions", symbol: "text.cursor" },
  { id: "privacy", title: "Privacy", symbol: "hand.raised" },
];

// Null for a name the toolbar should never send.
export function parseSettingsPane(id: string): MacSettingsPane | null {
  return SETTINGS_PANES.find((pane) => pane.id === id)?.id ?? null;
}
