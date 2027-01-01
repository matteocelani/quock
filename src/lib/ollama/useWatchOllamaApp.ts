import React from "react";
import { onAppReturn } from "@/lib/device/appFront";
import { isMac } from "@/lib/device/idiom";
import { lookForOllamaApp } from "@/lib/ollama/ollamaApp";

// Mounted once, at the app root: the person may install Ollama in the browser and come back.
export function useWatchOllamaApp(): void {
  React.useEffect(() => {
    if (!isMac()) return undefined;
    void lookForOllamaApp();
    return onAppReturn(() => void lookForOllamaApp());
  }, []);
}
