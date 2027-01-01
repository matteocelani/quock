import type { CloudModel } from "@/modules/models/api/models";
import { APPLE_INTELLIGENCE_CLOUD_MODEL } from "@/modules/models/lib/appleIntelligenceModel";
import { chooseMacModel } from "@/modules/models/lib/macDefaultModel";

const cloud: CloudModel[] = [{ name: "a:cloud" }, { name: "b:cloud", isRecommended: true }];
const local: CloudModel[] = [
  APPLE_INTELLIGENCE_CLOUD_MODEL,
  { name: "new:4b", isOnDevice: true },
  { name: "old:4b", isOnDevice: true },
];

it("takes the model in memory, then the newest here, then the cloud's first, then Apple's", () => {
  expect(chooseMacModel([...cloud, ...local], ["old:4b"])?.name).toBe("old:4b");
  expect(chooseMacModel([...cloud, ...local], ["gone:1b"])?.name).toBe("new:4b");
  expect(chooseMacModel([...cloud, APPLE_INTELLIGENCE_CLOUD_MODEL])?.name).toBe("b:cloud");
  expect(chooseMacModel([APPLE_INTELLIGENCE_CLOUD_MODEL])).toBe(APPLE_INTELLIGENCE_CLOUD_MODEL);
  expect(chooseMacModel([])).toBeNull();
});
