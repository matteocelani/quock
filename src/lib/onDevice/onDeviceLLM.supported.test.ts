import { isOnDeviceSupported } from "@/lib/onDevice/onDeviceLLM";

const mockIsSupported = jest.fn<boolean, []>(() => true);
jest.mock("expo", () => ({
  requireOptionalNativeModule: (): object => ({
    isSupported: (): boolean => mockIsSupported(),
  }),
}));

describe("isOnDeviceSupported", () => {
  it("asks the device once, however often the composer reads it", () => {
    for (let read = 0; read < 10; read += 1)
      expect(isOnDeviceSupported()).toBe(true);
    expect(mockIsSupported).toHaveBeenCalledTimes(1);
  });
});
