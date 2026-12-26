import { act, renderHook } from "@testing-library/react-native";
import { AppState } from "react-native";
import type { AppleIntelligenceState } from "@/lib/onDevice/appleIntelligence";
import { useOnDeviceSupport } from "@/modules/models/hooks/useOnDeviceSupport";

let mockIsEngineSupported = false;
let mockAppleState: AppleIntelligenceState = "notEligible";

jest.mock("@/lib/onDevice/onDeviceLLM", () => ({
  isOnDeviceSupported: (): boolean => mockIsEngineSupported,
}));
jest.mock("@/lib/onDevice/appleIntelligence", () => ({
  readAppleIntelligenceState: (): AppleIntelligenceState => mockAppleState,
}));

describe("useOnDeviceSupport", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it.each([
    [
      false,
      "available",
      { canDownload: false, hasLocalModels: true, canUseLocalModel: true },
    ],
    [
      false,
      "off",
      { canDownload: false, hasLocalModels: true, canUseLocalModel: false },
    ],
    [
      false,
      "preparing",
      { canDownload: false, hasLocalModels: true, canUseLocalModel: false },
    ],
    [
      false,
      "notEligible",
      { canDownload: false, hasLocalModels: false, canUseLocalModel: false },
    ],
    [
      true,
      "notEligible",
      { canDownload: true, hasLocalModels: true, canUseLocalModel: true },
    ],
    [
      true,
      "off",
      { canDownload: true, hasLocalModels: true, canUseLocalModel: true },
    ],
  ] as const)(
    "engine %s, Apple Intelligence %s",
    (isEngineSupported, appleState, expected) => {
      mockIsEngineSupported = isEngineSupported;
      mockAppleState = appleState;
      expect(renderHook(() => useOnDeviceSupport()).result.current).toEqual({
        appleState,
        ...expected,
      });
    },
  );

  it("follows Apple Intelligence as it is turned on in Settings and gets ready", () => {
    jest.useFakeTimers();
    const listen = jest.spyOn(AppState, "addEventListener");
    mockIsEngineSupported = false;
    mockAppleState = "off";
    const { result } = renderHook(() => useOnDeviceSupport());
    mockAppleState = "preparing";
    act(() => listen.mock.calls.forEach(([, onChange]) => onChange("active")));
    expect(result.current).toMatchObject({
      appleState: "preparing",
      canUseLocalModel: false,
    });
    mockAppleState = "available";
    act(() => jest.runOnlyPendingTimers());
    expect(result.current).toMatchObject({
      appleState: "available",
      canUseLocalModel: true,
    });
  });
});
