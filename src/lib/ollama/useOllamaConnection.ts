import React from "react";
import { AppState } from "react-native";
import { useShallow } from "zustand/react/shallow";
import { isMac } from "@/lib/device/idiom";
import { checkOllama } from "@/lib/ollama/connection";
import { OLLAMA_RETRY_INTERVAL_MS } from "@/lib/ollama/constants";
import { describeOllama, type OllamaDescription } from "@/lib/ollama/describe";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";

export interface OllamaConnection extends Omit<OllamaDescription, "changesAt"> {
  version: string | null;
  isCloudOff: boolean;
}

// Mounted once, at the app root: looks at start, when the app comes forward, and every few seconds while nothing answers.
export function useWatchOllama(): void {
  const phase = useOllamaStore((s) => s.phase);
  React.useEffect(() => {
    if (!isMac()) return undefined;
    void checkOllama();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void checkOllama();
    });
    return (): void => subscription.remove();
  }, []);
  React.useEffect(() => {
    if (!isMac() || phase === "running") return undefined;
    const timer = setInterval(() => void checkOllama(), OLLAMA_RETRY_INTERVAL_MS);
    return (): void => clearInterval(timer);
  }, [phase]);
}

// What the interface says about the connection; it re-renders by itself when a wait runs out.
export function useOllamaConnection(): OllamaConnection {
  const facts = useOllamaStore(
    useShallow((s) => ({
      phase: s.phase,
      checkingSince: s.checkingSince,
      openedAt: s.openedAt,
      isAppInstalled: s.isAppInstalled,
    })),
  );
  const version = useOllamaStore((s) => s.version);
  const isCloudOff = useOllamaStore((s) => s.isCloudOff);
  const hasSeenOllama = useOllamaPrefsStore((s) => s.hasSeenOllama);
  const [now, setNow] = React.useState(() => Date.now());
  const { status, canOpen, changesAt } = describeOllama({ ...facts, hasSeenOllama }, now);
  React.useEffect(() => {
    if (changesAt === null) return undefined;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, changesAt - Date.now()));
    return (): void => clearTimeout(timer);
  }, [changesAt, now]);
  return { status, canOpen, version, isCloudOff };
}
