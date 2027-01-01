import { modelToKeep, opensWithDownload } from "@/components/mac/onboarding/arrival";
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

  it("opens the download sheet whenever Ollama answers and has no models", () => {
    expect(opensWithDownload({ ollama: "running", modelCount: 0 })).toBe(true);
    expect(opensWithDownload({ ollama: "running", modelCount: 1 })).toBe(false);
    // Not read yet.
    expect(opensWithDownload({ ollama: "running", modelCount: null })).toBe(false);
    expect(opensWithDownload({ ollama: "notRunning", modelCount: 0 })).toBe(false);
  });
});
