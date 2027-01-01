// Which model a Mac starts with. Never a surprise about where a message goes: one installed here comes before the cloud.

import { isAppleIntelligenceModel } from "@/lib/onDevice/appleIntelligence";
import type { CloudModel } from "@/modules/models/api/models";

// `models` lists the installed ones newest first. A model already in memory answers at once, so it leads.
export function chooseMacModel(models: readonly CloudModel[], loaded: readonly string[] = []): CloudModel | null {
  const installed = models.filter((m) => m.isOnDevice === true && !isAppleIntelligenceModel(m.name));
  return (
    installed.find((m) => loaded.includes(m.name)) ??
    installed[0] ??
    models.find((m) => m.isOnDevice !== true && m.isRecommended === true) ??
    models.find((m) => isAppleIntelligenceModel(m.name)) ??
    null
  );
}
