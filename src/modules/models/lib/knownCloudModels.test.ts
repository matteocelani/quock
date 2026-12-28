import { mmkvStorage } from "@/lib/stores/mmkv-storage";
import { readKnownCloudModels, writeKnownCloudModels } from "@/modules/models/lib/knownCloudModels";

describe("the last known cloud models", () => {
  beforeEach(() => void mmkvStorage.removeItem("quock.cloudModels"));

  it("reads back what was written", () => {
    expect(readKnownCloudModels()).toBeUndefined();
    writeKnownCloudModels([{ name: "glm-5.3", isRecommended: true }]);
    expect(readKnownCloudModels()).toEqual([{ name: "glm-5.3", isRecommended: true }]);
  });

  it("keeps the last good list when an empty one arrives", () => {
    writeKnownCloudModels([{ name: "glm-5.3" }]);
    writeKnownCloudModels([]);
    expect(readKnownCloudModels()).toEqual([{ name: "glm-5.3" }]);
  });

  it("ignores a list it cannot read", () => {
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    for (const bad of ["{", "[]", "[1]", '[{"model":"x"}]', "null"]) {
      void mmkvStorage.setItem("quock.cloudModels", bad);
      expect(readKnownCloudModels()).toBeUndefined();
    }
  });
});
