import {
  generateAppleIntelligence,
  isAppleIntelligenceModel,
  parseAppleIntelligenceState,
  readAppleIntelligenceState,
} from "@/lib/onDevice/appleIntelligence";
import { isOnDeviceModelName } from "@/lib/onDevice/onDeviceLLM";
import { mergeAvailableModels } from "@/modules/models/hooks/useAvailableModels";

describe("Apple Intelligence", () => {
  it("is recognised as an on-device model by its name", () => {
    expect(isAppleIntelligenceModel("apple-intelligence")).toBe(true);
    expect(isOnDeviceModelName("apple-intelligence")).toBe(true);
    expect(isAppleIntelligenceModel("glm-5.2")).toBe(false);
  });

  it("reads the four states and treats anything else as not eligible", () => {
    expect(parseAppleIntelligenceState("available")).toBe("available");
    expect(parseAppleIntelligenceState("off")).toBe("off");
    expect(parseAppleIntelligenceState("preparing")).toBe("preparing");
    expect(parseAppleIntelligenceState("weird")).toBe("notEligible");
    expect(parseAppleIntelligenceState(undefined)).toBe("notEligible");
  });

  it("degrades to not eligible where the native module is absent", async () => {
    expect(readAppleIntelligenceState()).toBe("notEligible");
    await expect(generateAppleIntelligence("r", [], 10)).rejects.toThrow();
  });

  it("joins the model list only while it can answer", () => {
    const cloud = { data: [{ name: "glm-5.2" }], isLoading: false, isError: false };
    const names = (apple: Parameters<typeof mergeAvailableModels>[2]): string[] | undefined =>
      mergeAvailableModels(cloud, [], apple).data?.map((m) => m.name);
    expect(names("available")).toEqual(["glm-5.2", "apple-intelligence"]);
    expect(names("off")).toEqual(["glm-5.2"]);
    expect(names("preparing")).toEqual(["glm-5.2"]);
    expect(names("notEligible")).toEqual(["glm-5.2"]);
  });
});
