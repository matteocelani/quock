// The one line the sidebar's foot says about Ollama, or null while all is well. The composer explains what it means for
// the chat, and the Models window offers to get it: this row never repeats either.

import type { OllamaStatus } from "@/lib/ollama/describe";

export type OllamaRowAction = "open" | "checkAgain" | "details";

export interface OllamaRowCopy {
  text: string;
  isBusy: boolean;
  action: OllamaRowAction | null;
}

export const OLLAMA_ROW_ACTIONS: Record<OllamaRowAction, string> = {
  open: "Open",
  checkAgain: "Check Again",
  details: "Details",
} as const;

// design: 60-ollama.mac.html#Mac · Ollama · status rows
export function ollamaRowCopy(status: OllamaStatus, canOpen: boolean): OllamaRowCopy | null {
  switch (status) {
    case "looking":
      return { text: "Looking for Ollama…", isBusy: true, action: null };
    case "notRunning":
      return { text: "Ollama isn't running", isBusy: false, action: canOpen ? "open" : "checkAgain" };
    case "starting":
      return { text: "Starting Ollama…", isBusy: true, action: null };
    case "slowToStart":
      return { text: "Ollama is slow to start", isBusy: false, action: "checkAgain" };
    case "tooOld":
      return { text: "Ollama needs an update", isBusy: false, action: "details" };
    case "refused":
      return { text: "Ollama refused the connection", isBusy: false, action: "details" };
    case "running":
    case "checking":
    case "notInstalled":
      return null;
  }
}
