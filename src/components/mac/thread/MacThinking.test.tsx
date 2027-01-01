import { render, screen } from "@testing-library/react-native";
import React from "react";
import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { MacStepRow } from "@/components/mac/thread/MacThinking";
import { macThread } from "@/lib/design/tokens/components/macThread";

jest.mock("@/lib/theme/ThemeContext", () => ({ useThemeColors: () => ({}) }));

const STEP = { title: "Counting whole weeks", lines: ["Six whole weeks make 30 weekdays."] };

async function columnHeight(isLast: boolean): Promise<ViewStyle["minHeight"]> {
  await render(<MacStepRow step={STEP} isLast={isLast} isActive={false} isOpen={false} seconds={3} delayMs={0} isLive onToggle={jest.fn()} />);
  const column = screen.getByTestId("thinking-step").children[0];
  if (column === undefined || typeof column === "string") throw new Error("the step has no column for its mark");
  return StyleSheet.flatten(column.props.style as StyleProp<ViewStyle>).minHeight;
}

describe("MacStepRow", () => {
  // The rail only flexes: left to hold the row open, it let the next live step land 8 pt too close.
  it("keeps the rail's room in the column of its mark, whatever the rail does", async () => {
    const { lineHeight, railMin } = macThread.steps;
    expect(await columnHeight(false)).toBe(lineHeight + railMin);
  });

  it("asks for no more than its line when it is the last", async () => {
    expect(await columnHeight(true)).toBe(macThread.steps.lineHeight);
  });
});
