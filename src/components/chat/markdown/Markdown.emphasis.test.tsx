import { render, screen } from "@testing-library/react-native";
import React from "react";
import type { View } from "react-native";
import { Markdown } from "@/components/chat/markdown/Markdown";

jest.mock("@/lib/native/NativeSelectableText", () => ({
  isNativeSelectionSupported: false,
  NativeSelectableText: null,
}));
jest.mock("@/components/chat/markdown/CodeBlock", () => ({ CodeBlock: (): null => null }));
jest.mock("@/lib/theme/ThemeContext", () => ({
  useTheme: (): object => ({ resolved: "light" }),
  useThemeColors: (): object => ({}),
}));

const anchorSpace = React.createRef<View>();

it("draws italics, links and formulas inside bold with both faces, and no marker", () => {
  render(
    <Markdown
      source={"**The *Silver Heron*, on [its page](https://x.test), costs $x = 5$**"}
      anchorSpace={anchorSpace}
    />,
  );
  // The classes a word is drawn with, its own and those of the spans around it.
  const classesOf = (word: string): string => {
    const classes: string[] = [];
    for (let node: ReturnType<typeof screen.getByText> | null = screen.getByText(word); node; node = node.parent) {
      classes.push(String(node.props.className ?? ""));
    }
    return classes.join(" ");
  };
  expect(classesOf("Silver Heron")).toMatch(/font-semibold.*italic/);
  expect(classesOf("its page")).toMatch(/font-semibold/);
  expect(classesOf("x")).toMatch(/italic.*font-semibold/);
  expect(classesOf(", costs ")).not.toMatch(/italic/);
  expect(screen.queryByText(/\*/)).toBeNull();
});
