import { APPLE_INTELLIGENCE_LABEL, isAppleIntelligenceModel } from "@/lib/onDevice/appleIntelligence";
import type { CloudModel } from "@/modules/models/api/models";
import { formatModelName } from "@/modules/models/lib/formatModelName";

export interface ModelDescription {
  // As the app writes it, or null with no model picked.
  modelName: string | null;
  isOnDevice: boolean;
  isAppleIntelligence: boolean;
}

// What a header says of a model: its name and where it runs, whether from the cloud, a download or iOS itself.
export function describeModel(model: CloudModel | null): ModelDescription {
  if (model === null) return { modelName: null, isOnDevice: false, isAppleIntelligence: false };
  const isAppleIntelligence = isAppleIntelligenceModel(model.name);
  return {
    modelName: isAppleIntelligence ? APPLE_INTELLIGENCE_LABEL : formatModelName(model.name),
    isOnDevice: model.isOnDevice === true,
    isAppleIntelligence,
  };
}
