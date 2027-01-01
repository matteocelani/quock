import { AppState } from "react-native";
import { isAppAway, onAppReturn } from "@/lib/device/appFront";
import { pretendMac } from "@/lib/device/testMac";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";

let mockIsFront = true;
const mockListeners = new Set<(body: { isFront: boolean }) => void>();
jest.mock("@/lib/mac/macShell", () => ({
  macShell: { isFront: (): boolean => mockIsFront },
  onMacShell: (_: string, listener: (body: { isFront: boolean }) => void): (() => void) => {
    mockListeners.add(listener);
    return () => mockListeners.delete(listener);
  },
}));

describe("where the person is", () => {
  it("follows the app's state on a phone", () => {
    const add = jest.spyOn(AppState, "addEventListener");
    const listener = jest.fn();
    onAppReturn(listener);
    const change = add.mock.calls[0]?.[1];
    change?.("background");
    expect(listener).not.toHaveBeenCalled();
    change?.("active");
    expect(listener).toHaveBeenCalledTimes(1);
    add.mockRestore();
  });

  describe("on the Mac", () => {
    let restore: () => void;
    beforeEach(() => {
      restore = pretendMac();
      mockIsFront = true;
      useMacWindowStore.setState({ openWindows: ["main"] });
    });
    afterEach(() => restore());

    it("is away behind another app, and with no window left", () => {
      expect(isAppAway()).toBe(false);
      mockIsFront = false;
      expect(isAppAway()).toBe(true);
      mockIsFront = true;
      useMacWindowStore.setState({ openWindows: ["settings"] });
      expect(isAppAway()).toBe(true);
    });

    it("tells only of a return", () => {
      const listener = jest.fn();
      const stop = onAppReturn(listener);
      for (const isFront of [false, true]) mockListeners.forEach((tell) => tell({ isFront }));
      expect(listener).toHaveBeenCalledTimes(1);
      stop();
      expect(mockListeners.size).toBe(0);
    });
  });
});
