import { act, render, screen } from "@testing-library/react-native";
import React from "react";
import { Dimensions } from "react-native";
import { Text } from "@/components/ui/Text";

function classesOf(testID: string): string[] {
  return String(screen.getByTestId(testID).props.className ?? "").split(/\s+/);
}

describe("Text family", () => {
  it("sets code in mono, nested or not, and never with font-sans beside it", () => {
    render(
      <Text variant="code" testID="outer">
        a{" "}
        <Text variant="code" testID="nested">
          b
        </Text>
      </Text>,
    );
    for (const id of ["outer", "nested"]) {
      expect(classesOf(id)).toContain("font-mono");
      expect(classesOf(id)).not.toContain("font-sans");
    }
  });

  it("sets an isMonospaced span in mono at its own variant's size", () => {
    render(
      <Text testID="outer">
        a{" "}
        <Text variant="subhead" isMonospaced testID="nested">
          b
        </Text>
      </Text>,
    );
    expect(classesOf("nested")).toEqual(
      expect.arrayContaining(["font-mono", "text-subhead"]),
    );
    expect(classesOf("nested")).not.toContain("text-footnote");
    expect(classesOf("outer")).toContain("font-sans");
  });

  it("lets a plain nested span inherit its family", () => {
    render(
      <Text testID="outer">
        a <Text testID="nested">b</Text>
      </Text>,
    );
    expect(classesOf("nested")).not.toContain("font-sans");
    expect(classesOf("nested")).not.toContain("font-mono");
  });
});

describe("Text under a new system text size", () => {
  const window = Dimensions.get("window");
  const resize = (change: object): void => act(() => Dimensions.set({ window: { ...window, ...change } }));
  afterEach(() => resize({}));

  it("is drawn anew, as React Native would keep its old height, and stays itself when only the window turns", () => {
    render(<Text testID="line">a</Text>);
    const first = screen.getByTestId("line");
    resize({ width: window.height, height: window.width });
    expect(screen.getByTestId("line")).toBe(first);
    resize({ fontScale: window.fontScale + 1 });
    expect(screen.getByTestId("line")).not.toBe(first);
  });
});
