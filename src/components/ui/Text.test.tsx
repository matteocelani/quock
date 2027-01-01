import { render, screen } from "@testing-library/react-native";
import React from "react";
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
