// The Apple Intelligence card in each of its four states, first in the Local tab of the real Model sheet: Qwen 0.8b
// and 2b and Gemma e2b downloaded, 37.3 GB free.

import React from "react";
import { GEMMA_E2B, QWEN_2, QWENS, local, localScreen } from "@/components/dev/previews/model";
import { BYTES_PER_GB } from "@/lib/constants/magic-numbers";
import { APPLE_INTELLIGENCE_MODEL, type AppleIntelligenceState } from "@/lib/onDevice/appleIntelligence";

function frame(appleState: AppleIntelligenceState, isSelected: boolean): React.ReactElement {
  return localScreen({
    appleState,
    activeName: isSelected ? APPLE_INTELLIGENCE_MODEL : QWEN_2,
    installed: [...QWENS, local(GEMMA_E2B, 3.9 * BYTES_PER_GB)],
    downloads: [],
    freeBytes: 37.3 * BYTES_PER_GB,
  });
}

export const previews: Record<string, () => React.ReactElement> = {
  "Model · Apple Intelligence selected": () => frame("available", true),
  "Model · Apple Intelligence off": () => frame("off", false),
  "Model · Apple Intelligence not available": () => frame("notEligible", false),
  "Model · Apple Intelligence getting ready": () => frame("preparing", false),
};
