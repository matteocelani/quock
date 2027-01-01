import { runMacCommand } from "@/components/mac/commandRegistry";
import type { MacThreadActions } from "@/components/mac/thread/MacThread";
import { openOllamaApp } from "@/lib/ollama/ollamaApp";

// What a notice in the thread asks of the window. The composer holds this chat's model menu, where both kinds are listed.
export const MAC_THREAD_ACTIONS: MacThreadActions = {
  onOpenOllama: openOllamaApp,
  onChooseModel: () => {
    runMacCommand("openModelMenu");
  },
};
