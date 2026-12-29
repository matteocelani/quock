// Warms the chat's on-device model while the user is still typing: on an iPhone the first message otherwise waits
// seconds for the model to load and its GPU kernels to be built. Does nothing for cloud models or one not downloaded.

import { useEffect } from "react";
import { AppState } from "react-native";
import {
  isAppleIntelligenceModel,
  prewarmAppleIntelligence,
} from "@/lib/onDevice/appleIntelligence";
import {
  holdOnDeviceModel,
  prepareOnDeviceModel,
  subscribeOnDeviceIdle,
} from "@/lib/onDevice/onDeviceEngine";
import {
  isOnDeviceModelName,
  subscribeOnDevicePullEnd,
} from "@/lib/onDevice/onDeviceLLM";
import { useOnDevicePreparingStore } from "@/modules/models/stores/onDevicePreparing.store";

export function usePrepareOnDeviceModel(modelName: string | undefined): void {
  useEffect(() => {
    if (!modelName || !isOnDeviceModelName(modelName)) return;
    let isDone = false;
    let isLeft = false;
    let isTrying = false;
    let shouldTryAgain = false;
    let hasBeenInBackground = false;
    const attempt = async (): Promise<void> => {
      if (isDone || isLeft) return;
      // The reply that kept the engine busy can end while its refusal is still on the way here.
      if (isTrying) {
        shouldTryAgain = true;
        return;
      }
      isTrying = true;
      useOnDevicePreparingStore.getState().setModel(modelName);
      try {
        const isReady = isAppleIntelligenceModel(modelName)
          ? await prewarmAppleIntelligence()
          : await prepareOnDeviceModel(modelName);
        if (isReady) isDone = true;
      } catch (err) {
        // Best effort: a failure here (low memory, say) surfaces again, with its message, when the user sends.
        console.warn("usePrepareOnDeviceModel: prepare failed", err);
        isDone = true;
      }
      isTrying = false;
      const store = useOnDevicePreparingStore.getState();
      if (store.model === modelName) store.setModel(null);
      if (shouldTryAgain) {
        shouldTryAgain = false;
        void attempt();
      }
    };
    const isEngineModel = !isAppleIntelligenceModel(modelName);
    const hold = isEngineModel ? holdOnDeviceModel() : null;
    // Refused while a reply runs or the app is not active yet, so it is asked again when either changes.
    const idle = subscribeOnDeviceIdle((): void => void attempt());
    const pullEnd = subscribeOnDevicePullEnd((): void => {
      if (isEngineModel) isDone = false;
      void attempt();
    });
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "background") hasBeenInBackground = true;
      if (state !== "active") return;
      // The engine lets the model go while the app is away, though not under Control Center or a banner.
      if (hasBeenInBackground) isDone = false;
      hasBeenInBackground = false;
      void attempt();
    });
    void attempt();
    return (): void => {
      isLeft = true;
      hold?.remove();
      idle.remove();
      pullEnd.remove();
      appState.remove();
    };
  }, [modelName]);
}
