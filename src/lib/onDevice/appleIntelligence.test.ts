import {
  generateAppleIntelligence,
  isAppleIntelligenceModel,
  parseAppleIntelligenceState,
  prewarmAppleIntelligence,
  readAppleIntelligenceState,
} from "@/lib/onDevice/appleIntelligence";
import { isOnDeviceModelName, type OnDeviceAsk } from "@/lib/onDevice/onDeviceLLM";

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
    await expect(prewarmAppleIntelligence()).resolves.toBe(false);
    await expect(generateAppleIntelligence({} as OnDeviceAsk)).rejects.toThrow();
  });
});
