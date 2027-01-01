import { render, screen } from "@testing-library/react-native";
import React from "react";
import { StyleSheet } from "react-native";
import { MacHairline } from "@/components/mac/MacHairline";

const RETINA_LINE = 0.5;

// Where the drawn line ends when its box is half a point from `top`: a pixel is filled when its centre is inside.
async function drawnSpan(top: number): Promise<[number, number]> {
  await render(<MacHairline edge="top" />);
  const style = StyleSheet.flatten(screen.getByTestId("mac-hairline").props.style) as { transform: { scaleY: number }[] };
  const extra = (RETINA_LINE * ((style.transform[0]?.scaleY ?? 1) - 1)) / 2;
  return [top - extra, top + RETINA_LINE + extra];
}

describe("MacHairline", () => {
  it("fills one pixel on a Retina display and on any other", async () => {
    const [from, to] = await drawnSpan(0);
    const filled = (size: number): number[] =>
      [-1, 0, 1, 2].filter((pixel) => (pixel + 0.5) * size > from && (pixel + 0.5) * size < to);
    expect(filled(0.5)).toEqual([0]);
    expect(filled(1)).toEqual([0]);
  });
});
