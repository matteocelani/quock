// The Ollama app itself: opening it, looking again, where to get it. Opening always follows a click. Nothing here
// throws, because each caller is a button with nothing better to say about a failure.

import { Linking } from "react-native";
import { OLLAMA_LINKS } from "@/lib/api/config";
import { isMac } from "@/lib/device/idiom";
import { checkOllama } from "@/lib/ollama/connection";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";

const APP_URL = "ollama://";

async function open(url: string): Promise<boolean> {
  try {
    await Linking.openURL(url);
    return true;
  } catch (err) {
    console.warn("[ollama] could not open", url, err);
    return false;
  }
}

export function openOllamaApp(): void {
  const { phase, setOpened } = useOllamaStore.getState();
  // One that answers is only brought forward: nothing is starting, and a start left on record would outlive it.
  const isStarting = phase === "stopped" || phase === "unknown";
  void open(APP_URL).then((isOpen) => {
    if (isStarting && isOpen) setOpened(Date.now());
    void checkOllama();
  });
}

export function recheckOllama(): void {
  useOllamaStore.getState().setOpened(null);
  void checkOllama();
}

export function getOllama(): void {
  void open(OLLAMA_LINKS.download);
}

// Whether the app is installed. Needs the `ollama` scheme in the Info.plist (modules/mac-shell/app.plugin.js).
export async function lookForOllamaApp(): Promise<void> {
  if (!isMac()) return;
  try {
    const isInstalled = await Linking.canOpenURL(APP_URL);
    useOllamaStore.getState().setAppInstalled(isInstalled);
    // Before Ollama answers now, its phase is of the last look: an app just moved to the Trash would still run.
    if (!isInstalled) await checkOllama();
    // Missing while Ollama answers, it came from a command line.
    if (isInstalled || useOllamaStore.getState().phase === "running") {
      useOllamaPrefsStore.getState().setHadApp(isInstalled);
    }
  } catch (err) {
    console.warn("[ollama] could not look for the app", err);
  }
}
