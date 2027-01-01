// The two alerts behind a "Details" button: an Ollama too old for Quock, and an address another app answers.

import { macAlert } from "@/lib/mac/macAlert";
import { openMacSettings } from "@/lib/mac/openMacSettings";
import { OLLAMA_MIN_VERSION } from "@/lib/ollama/constants";
import { openOllamaApp } from "@/lib/ollama/ollamaApp";
import { useOllamaStore } from "@/lib/stores/ollama.store";

// design: 60-ollama.mac.html#Mac · Ollama · alerts
export function explainOldOllama(): void {
  const { version } = useOllamaStore.getState();
  const found = version === null ? "" : ` This Mac has ${version}.`;
  macAlert(
    "Update Ollama to use it with Quock",
    `Quock needs Ollama ${OLLAMA_MIN_VERSION} or later.${found} Ollama updates from its icon in the menu bar.`,
    [
      { text: "Not Now", style: "cancel" },
      { text: "Open Ollama", isPreferred: true, onPress: openOllamaApp },
    ],
  );
}

export function explainRefusedOllama(): void {
  macAlert(
    "Ollama refused the connection",
    "Another app may be using Ollama's address. Check it in Settings.",
    [
      { text: "Not Now", style: "cancel" },
      { text: "Open Settings", isPreferred: true, onPress: () => openMacSettings("ollama") },
    ],
  );
}
