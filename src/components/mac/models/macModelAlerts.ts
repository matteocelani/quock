// What the Models window asks before something cannot be taken back. Native alerts, attached to that window.

import { macAlert } from "@/lib/mac/macAlert";
import { formatModelBytes } from "@/modules/models/lib/localModels";

// design: 30-model.mac.html#Mac · Models · delete
export function askDeleteModel(label: string, bytes: number, onDelete: () => void): void {
  macAlert(
    `Delete ${label}?`,
    `This removes it from Ollama, so other apps that use Ollama lose it too. It frees up to ${formatModelBytes(bytes)}. You can download it again.`,
    [
      { text: "Delete", style: "destructive", onPress: onDelete },
      { text: "Cancel", style: "cancel" },
    ],
  );
}

export function explainModelInUse(label: string): void {
  macAlert(`${label} is being used. Stop the reply first.`);
}

export function askStopDownload(label: string, completed: number, onStop: () => void): void {
  macAlert(
    `Stop downloading ${label}?`,
    `The ${formatModelBytes(completed)} downloaded so far may be lost.`,
    [
      { text: "Stop Download", style: "destructive", onPress: onStop },
      { text: "Keep Downloading", style: "cancel" },
    ],
  );
}
