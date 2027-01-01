import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { StyleSheet, View } from "react-native";
import { MacActionRow } from "@/components/mac/thread/MacActionRow";
import { MacThread } from "@/components/mac/thread/MacThread";
import { MacTurn } from "@/components/mac/thread/MacTurn";
import { Text } from "@/components/ui/Text";
import { asMessageId } from "@/lib/types/ids";

jest.mock("@/lib/mac/MacControl", () => {
  const mockReact = jest.requireActual<typeof React>("react");
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    MacControl: ({ onHoverChange, children }: { onHoverChange?: (isHovered: boolean) => void; children: React.ReactNode }) =>
      mockReact.createElement(native.View, { testID: "turn", ...{ onHoverChange } }, children),
  };
});

const first = asMessageId(1);
const second = asMessageId(3);

function hover(row: number, isHovered: boolean): void {
  fireEvent(screen.getAllByTestId("turn")[row], "hoverChange", isHovered);
}

// Whether each row's actions are in sight, top to bottom.
function shown(): boolean[] {
  return screen.getAllByTestId("actions").map((row) => {
    const [line] = row.children;
    if (line === undefined || typeof line === "string") throw new Error("no line of actions");
    return StyleSheet.flatten(line.props.style)?.opacity === undefined;
  });
}

describe("the actions under the messages", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    render(
      <MacThread>
        {[first, first, second, second].map((exchangeId, index) => (
          <MacTurn key={index} exchangeId={exchangeId} isLast={index === 3}>
            <View>
              <MacActionRow side={index % 2 === 0 ? "user" : "reply"} testID="actions">
                <Text>Copy</Text>
              </MacActionRow>
            </View>
          </MacTurn>
        ))}
      </MacThread>,
    );
  });
  afterEach(() => jest.useRealTimers());

  it("stay in sight under the last reply only, and mounted under every message", () => {
    expect(shown()).toEqual([false, false, false, true]);
    expect(screen.getAllByText("Copy")).toHaveLength(4);
  });

  it("show under both halves of the exchange pointed at, and leave after a moment", () => {
    hover(1, true);
    expect(shown()).toEqual([true, true, false, true]);
    hover(1, false);
    expect(shown()).toEqual([true, true, false, true]);
    act(() => jest.advanceTimersByTime(200));
    expect(shown()).toEqual([false, false, false, true]);
  });

  it("follow the pointer to the next exchange even when the one left reports last", () => {
    hover(1, true);
    hover(2, true);
    hover(1, false);
    act(() => jest.advanceTimersByTime(200));
    expect(shown()).toEqual([false, false, true, true]);
  });
});
