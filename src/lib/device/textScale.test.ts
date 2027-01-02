import { act, render, renderHook } from "@testing-library/react-native";
import React from "react";
import { PixelRatio } from "react-native";
import { DeviceProvider } from "@/lib/device/DeviceProvider";
import { isLargeTextScale, useTextScale } from "@/lib/device/textScale";

let mockWindow = { width: 400, height: 800, scale: 3, fontScale: 1 };
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({ __esModule: true, default: (): object => mockWindow }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: (): object => ({ top: 0, right: 0, bottom: 0, left: 0 }) }));

describe("useTextScale", () => {
  it("renders again for a new text size, never for a turned or resized window", () => {
    jest.spyOn(PixelRatio, "getFontScale").mockImplementation(() => mockWindow.fontScale);
    const provider = (): React.ReactElement => React.createElement(DeviceProvider, null, null);
    const { rerender } = render(provider());
    const change = (next: Partial<typeof mockWindow>): void => {
      mockWindow = { ...mockWindow, ...next };
      act(() => rerender(provider()));
    };
    let renders = 0;
    const { result } = renderHook(() => {
      renders += 1;
      return useTextScale();
    });
    change({ width: 800, height: 400 });
    expect(renders).toBe(1);
    change({ fontScale: 2 });
    expect(result.current).toEqual({ fontScale: 2, isLarge: true });
    expect(renders).toBe(2);
  });
});

describe("isLargeTextScale", () => {
  it("is false at default and large non-accessibility sizes", () => {
    expect(isLargeTextScale(1)).toBe(false);
    expect(isLargeTextScale(1.35)).toBe(false);
  });
  it("is true from the first accessibility size", () => {
    expect(isLargeTextScale(1.65)).toBe(true);
    expect(isLargeTextScale(2.2)).toBe(true);
  });
});
