import { act, renderHook } from "@testing-library/react-native";
import { Dimensions, type ScaledSize } from "react-native";
import { isLargeTextScale, useTextScale } from "@/lib/device/textScale";

describe("useTextScale", () => {
  const initial: ScaledSize = Dimensions.get("window");
  const change = (next: Partial<ScaledSize>): void =>
    act(() => Dimensions.set({ window: { ...initial, ...next }, screen: Dimensions.get("screen") }));
  afterEach(() => change({}));

  it("renders again for a new text size, never for a turned or resized window", () => {
    let renders = 0;
    const { result } = renderHook(() => {
      renders += 1;
      return useTextScale();
    });
    change({ width: initial.height, height: initial.width });
    expect(renders).toBe(1);
    change({ fontScale: initial.fontScale + 1 });
    expect(result.current.fontScale).toBe(initial.fontScale + 1);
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
