import { isLargeTextScale } from "@/lib/hooks/useIsLargeText";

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
