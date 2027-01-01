import { render, screen } from "@testing-library/react-native";
import React from "react";
import { ScaledText } from "@/components/ui/ScaledText";

let mockFontScale = 1;
jest.mock("@/lib/device/textScale", () => ({ useTextScale: (): object => ({ fontScale: mockFontScale }) }));

describe("ScaledText", () => {
  it("is drawn anew at a new text size, and only then", () => {
    const { rerender } = render(<ScaledText testID="line">a</ScaledText>);
    const first = screen.getByTestId("line");
    rerender(<ScaledText testID="line">b</ScaledText>);
    expect(screen.getByTestId("line")).toBe(first);
    mockFontScale = 2;
    rerender(<ScaledText testID="line">b</ScaledText>);
    expect(screen.getByTestId("line")).not.toBe(first);
  });
});
