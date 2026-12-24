// The Apple Intelligence entry of the merged model list: one fixed model, listed only while iOS can run it.

import type { CloudModel } from "@/modules/models/api/models";
import {
  APPLE_INTELLIGENCE_MODEL,
  type AppleIntelligenceState,
} from "@/lib/onDevice/appleIntelligence";

// No `bytes`: nothing of it lives in Quock's storage. It never sees images, so it claims completion only.
export const APPLE_INTELLIGENCE_CLOUD_MODEL: CloudModel = {
  name: APPLE_INTELLIGENCE_MODEL,
  isOnDevice: true,
  capabilities: ["completion"],
};

export function canPickAppleIntelligence(
  state: AppleIntelligenceState,
): boolean {
  return state === "available";
}
