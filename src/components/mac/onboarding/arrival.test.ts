import { arrivesAtModels, modelToKeep } from "@/components/mac/onboarding/arrival";
import type { FoundFacts } from "@/components/mac/onboarding/findings";
import { pretendMac } from "@/lib/device/testMac";

describe("how the first run ends", () => {
  let restore: () => void;
  beforeEach(() => {
    restore = pretendMac();
  });
  afterEach(() => restore());

  it("keeps an installed model at once", () => {
    expect(modelToKeep({ modelName: "qwen3:4b", isCloudComing: true, isOllamaHere: true })).toBe("qwen3:4b");
  });

  it("keeps the last resort only when nothing better can still be listed", () => {
    const apple = { modelName: "apple-intelligence", isCloudComing: false, isOllamaHere: false };
    expect(modelToKeep(apple)).toBe("apple-intelligence");
    expect(modelToKeep({ ...apple, isCloudComing: true })).toBeNull();
    expect(modelToKeep({ ...apple, isOllamaHere: true })).toBeNull();
    expect(modelToKeep({ ...apple, modelName: null })).toBeNull();
  });

  it("opens the models only when Ollama has none and nothing else answers", () => {
    const empty: FoundFacts = {
      ollama: "running",
      canOpen: true,
      modelCount: 0,
      isCloudOff: false,
      canSignInDirectly: false,
      account: "signedIn",
      accountLabel: null,
      apple: "notEligible",
    };
    expect(arrivesAtModels(empty, false)).toBe(true);
    expect(arrivesAtModels(empty, true)).toBe(false);
    expect(arrivesAtModels({ ...empty, modelCount: null }, false)).toBe(false);
    expect(arrivesAtModels({ ...empty, apple: "available" }, false)).toBe(false);
  });
});
