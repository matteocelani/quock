// What this device can do with local models. Two runtimes answer that, each with its own check: the download engine
// (`isOnDeviceSupported`: MLX or llama.cpp) and Apple Intelligence, which also runs in the iOS simulator, where MLX cannot.

import type { AppleIntelligenceState } from "@/lib/onDevice/appleIntelligence";
import { isOnDeviceSupported } from "@/lib/onDevice/onDeviceLLM";
import { useAppleIntelligence } from "@/modules/models/hooks/useAppleIntelligence";
import { canPickAppleIntelligence } from "@/modules/models/lib/appleIntelligenceModel";

export interface OnDeviceSupport {
  appleState: AppleIntelligenceState;
  // The download engine runs here: the library, the downloads and the free space mean something.
  canDownload: boolean;
  // There is a local model to show, even one still to be turned on or getting ready: the Local tab and the ways into it.
  hasLocalModels: boolean;
  // A local model can answer now or be downloaded: what an offer to switch to one has to keep.
  canUseLocalModel: boolean;
}

export function useOnDeviceSupport(): OnDeviceSupport {
  const appleState = useAppleIntelligence();
  const canDownload = isOnDeviceSupported();
  return {
    appleState,
    canDownload,
    hasLocalModels: canDownload || appleState !== "notEligible",
    canUseLocalModel: canDownload || canPickAppleIntelligence(appleState),
  };
}
